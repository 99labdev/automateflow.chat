import { useTranslations } from 'next-intl';

export default function CTA() {
  const t = useTranslations('cta');
  return (
    <section className="closing">
      <img src="/story/v5/closing.webp" alt="" width={1280} height={1280} loading="lazy" />
      <div>
        <h2>{t('title')}</h2>
        <a href="https://app.automateflow.chat/accounts/signup/" className="btn btn-primary">{t('button')}</a>
        <ul>{(t.raw('features') as string[]).map((f) => <li key={f}>{f}</li>)}</ul>
      </div>
    </section>
  );
}
