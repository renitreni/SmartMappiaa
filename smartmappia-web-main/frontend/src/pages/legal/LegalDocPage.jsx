import { LEGAL_DOCS } from '../../portal/lib/legalContent';
import LegalLayout from './LegalLayout';
import { isRTL, tr } from '../../lib/i18n.js';

// kind: 'privacy' | 'terms'. The html is developer-authored copy from
// legalContent.js with no user input anywhere in it, which is what makes
// dangerouslySetInnerHTML safe here; it is the same string the modal renders.
export default function LegalDocPage({ kind }) {
  const doc = LEGAL_DOCS[kind];
  if (!doc) return null;

  return (
    <LegalLayout title={tr(doc.title)}>
      {isRTL && (
        <p className="mb-6 rounded-2xl border border-brand-border bg-brand-peach p-4 text-sm font-bold text-brand-dark">
          {tr('This page is available in English only for now.')}
        </p>
      )}
      <div dir="ltr" lang="en" dangerouslySetInnerHTML={{ __html: doc.html }} />
    </LegalLayout>
  );
}
