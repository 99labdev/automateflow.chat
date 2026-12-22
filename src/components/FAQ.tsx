import { useTranslations } from 'next-intl';

const QUESTIONS = Array.from({ length: 8 }, (_, i) => `q${i + 1}`);

export default function FAQ() {
  const t = useTranslations('faq');
  return (
    <section id="faq" className="section faq">
      <div className="container container-wide faq-layout">
        <h2 className="section-title">{t('title')}</h2>
        <div>
          {QUESTIONS.map((q, i) => (
            <details key={q} name="faq" open={i === 0}>
              <summary>{t(`questions.${q}.question`)}</summary>
              <p>{t(`questions.${q}.answer`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
