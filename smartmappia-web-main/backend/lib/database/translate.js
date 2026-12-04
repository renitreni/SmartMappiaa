'use strict';

// PostgreSQL -> SQLite statement translator. The repositories keep their
// PostgreSQL SQL; this module rewrites the handful of PostgreSQL-only
// constructs they use so the same text runs on SQLite.

function maskLiterals(sql) {
  const literals = [];
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'") {
      const escaped = /[eE]$/.test(out) && !/[A-Za-z0-9_]e$/i.test(out.slice(-2));
      let j = i + 1;
      let value = '';
      while (j < sql.length) {
        if (escaped && sql[j] === '\\') { value += sql[j + 1] === "'" ? "''" : sql[j + 1]; j += 2; continue; }
        if (sql[j] === "'" && sql[j + 1] === "'") { value += "''"; j += 2; continue; }
        if (sql[j] === "'") break;
        value += sql[j];
        j += 1;
      }
      if (escaped) out = out.slice(0, -1);
      literals.push(`'${value}'`);
      out += `\u0000${literals.length - 1}\u0000`;
      i = j + 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return { masked: out, literals };
}

function unmask(masked, literals) {
  return masked.replace(/\u0000(\d+)\u0000/g, (_, n) => literals[Number(n)]);
}

function matchParen(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') { depth -= 1; if (depth === 0) return i; }
  }
  return -1;
}

// SQLite drops the JSON subtype across subquery boundaries, which would turn
// nested documents into escaped strings. Re-assert it with json().
function wrapJsonSubqueries(sql) {
  let out = sql;
  const re = /\(\s*SELECT\s+json_(?:group_array|object|array)\(/i;
  for (let guard = 0; guard < 500; guard += 1) {
    const found = re.exec(out);
    if (!found) break;
    const start = found.index;
    const end = matchParen(out, start);
    if (end < 0) break;
    const marked = out.slice(start, end + 1).replace(/^\(\s*SELECT/i, '(SELECT/*d*/');
    const prefix = out.slice(0, start);
    const coalesce = /COALESCE\(\s*$/i.exec(prefix);
    if (coalesce) {
      const callStart = coalesce.index;
      const callEnd = matchParen(out, callStart + coalesce[0].length - 1);
      const call = out.slice(callStart, start) + marked + out.slice(end + 1, callEnd + 1);
      out = `${out.slice(0, callStart)}json(${call})${out.slice(callEnd + 1)}`;
    } else {
      out = `${out.slice(0, start)}json(${marked})${out.slice(end + 1)}`;
    }
  }
  return out.replace(/\/\*d\*\//g, '');
}

function aliasTables(masked) {
  const map = new Map();
  const re = /\b(?:FROM|JOIN|UPDATE)\s+([a-z_][a-z0-9_]*)(?:\s+(?:AS\s+)?([a-z_][a-z0-9_]*))?/gi;
  const reserved = new Set(['where', 'on', 'set', 'left', 'right', 'inner', 'join', 'group', 'order',
    'limit', 'using', 'cross', 'full', 'returning', 'select', 'as', 'union', 'having', 'offset']);
  let m;
  while ((m = re.exec(masked))) {
    const table = m[1];
    const alias = m[2] && !reserved.has(m[2].toLowerCase()) ? m[2] : table;
    map.set(alias, table);
    map.set(table, table);
  }
  return map;
}

function expandToJsonb(masked, schema) {
  const tables = aliasTables(masked);
  return masked.replace(/\bto_jsonb\(\s*([a-z_][a-z0-9_]*)\s*\)/gi, (whole, alias) => {
    const table = tables.get(alias);
    const columns = table && schema.columns.get(table);
    if (!columns) return whole;
    const pairs = columns.map((c) => {
      const ref = `${alias}.${c.name}`;
      const type = c.type.toLowerCase();
      if (type === 'text_json' || type === 'text_arr') return `'${c.name}',json(${ref})`;
      if (type === 'integer_bool') {
        return `'${c.name}',CASE WHEN ${ref} IS NULL THEN NULL WHEN ${ref} THEN json('true') ELSE json('false') END`;
      }
      return `'${c.name}',${ref}`;
    });
    return `json_object(${pairs.join(',')})`;
  });
}

function jsonAliases(masked) {
  const aliases = new Set();
  const upper = masked.toUpperCase();
  const selectAt = upper.search(/\bSELECT\b/);
  if (selectAt < 0) return aliases;
  let depth = 0;
  let start = selectAt + 6;
  let item = '';
  const flush = () => {
    if (/json_(group_array|object|array)\(|\bjson\(/i.test(item)) {
      const alias = /\bAS\s+([a-z_][a-z0-9_]*)\s*$/i.exec(item.trim());
      if (alias) aliases.add(alias[1]);
    }
    item = '';
  };
  for (let i = start; i < masked.length; i += 1) {
    const ch = masked[i];
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (depth < 0) break;
    if (depth === 0) {
      if (/^\s*(FROM|WHERE|RETURNING|UNION|GROUP|ORDER|LIMIT)\b/i.test(masked.slice(i)) && /\s/.test(masked[i - 1] || ' ')) break;
      if (ch === ',') { flush(); continue; }
    }
    item += ch;
  }
  flush();
  return aliases;
}

function translate(sql, schema) {
  const { masked, literals } = maskLiterals(sql);
  let m = masked;

  m = m.replace(/\bpublic\./gi, '');
  m = m.replace(/::\s*(?:double precision|[a-z_][a-z0-9_]*)(?:\(\s*\d+(?:\s*,\s*\d+)?\s*\))?(?:\[\])?/gi, '');
  m = m.replace(/\$(\d+)/g, '?$1');
  m = m.replace(/\bILIKE\b/gi, 'LIKE');
  m = m.replace(/=\s*ANY\(\s*(\?\d+)\s*\)/gi, ' IN (SELECT value FROM json_each($1))');
  m = m.replace(/\bdate_trunc\(\s*\u0000\d+\u0000\s*,\s*now\(\)\s*\)/gi,
    "strftime('%Y-%m-%dT00:00:00.000Z','now')");
  m = m.replace(/\bnow\(\)\s*-\s*make_interval\(\s*days\s*=>\s*(\?\d+|\d+)\s*\)/gi,
    "strftime('%Y-%m-%dT%H:%M:%fZ','now','-'||$1||' days')");
  m = m.replace(/\bnow\(\)/gi, 'sm_now()');
  m = m.replace(/\bto_timestamp\(/gi, 'sm_ts(');
  m = m.replace(/\bextract\(\s*epoch\s+from\s+([a-z_][a-z0-9_.]*)\s*\)/gi, 'sm_epoch($1)');
  m = m.replace(/\bGREATEST\(/gi, 'max(').replace(/\bLEAST\(/gi, 'min(');
  m = m.replace(/\s+FOR\s+(?:UPDATE|SHARE)(?:\s+OF\s+[a-z_][a-z0-9_]*)?(?:\s+SKIP\s+LOCKED|\s+NOWAIT)?/gi, ' ');
  m = m.replace(/\bstring_agg\(/gi, 'group_concat(');
  m = m.replace(/\bjsonb?_agg\(/gi, 'json_group_array(');
  m = m.replace(/\bjsonb?_build_object\(/gi, 'json_object(');
  m = m.replace(/\bjsonb?_build_array\(/gi, 'json_array(');
  m = expandToJsonb(m, schema);
  m = wrapJsonSubqueries(m);

  // better-sqlite3 does not support ?NNN binding: renumber to plain ? and record the order.
  const paramOrder = [];
  m = m.replace(/\?(\d+)/g, (_, n) => { paramOrder.push(Number(n) - 1); return '?'; });

  return { sql: unmask(m, literals), jsonAliases: jsonAliases(m), paramOrder };
}

module.exports = { translate };
