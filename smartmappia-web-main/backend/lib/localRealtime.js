'use strict';

// In-process replacement for the Redis-backed realtime service: a topic -> SSE
// response registry. Valid only for a single API process (shared hosting).

const subscribers = new Map();

function publish(topic, event, payload) {
  const set = subscribers.get(topic);
  if (!set) return;
  const message = `data: ${JSON.stringify({ event, payload: payload ?? {} })}\n\n`;
  for (const res of set) if (!res.writableEnded) res.write(message);
}

function subscribe(topic, req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('event: connected\ndata: {}\n\n');
  if (!subscribers.has(topic)) subscribers.set(topic, new Set());
  subscribers.get(topic).add(res);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': heartbeat\n\n');
  }, 20000);
  req.on('close', () => {
    clearInterval(heartbeat);
    const set = subscribers.get(topic);
    if (set) {
      set.delete(res);
      if (!set.size) subscribers.delete(topic);
    }
  });
}

module.exports = { publish, subscribe };
