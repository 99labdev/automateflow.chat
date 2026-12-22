import { useLocale, useTranslations } from 'next-intl';

const PLANS = ['basic', 'standard', 'corporate'];

export default function Pricing() {
  const t = useTranslations('pricing');
  const locale = useLocale();
  const list = (key: string) => (
    <ul>{(t.raw(key) as string[]).map((f) => <li key={f}>{f}</li>)}</ul>
  );

  return (
    <section id="pricing" className="section pricing">
      <div className="container container-wide">
        <h2 className="section-title">{t('title')}</h2>
        <p className="section-subtitle">{t('subtitle')}</p>

        <div className="plans">
          {PLANS.map((p) => (
            <article key={p} className={p === 'standard' ? 'plan plan-featured' : 'plan'}>
              <h3>{t(`plans.${p}.name`)}</h3>
              <p className="price"><small>R$</small>{t(`plans.${p}.price`)}<small>{t('perMonth')}</small></p>
              <p className="credits">{Number(t(`plans.${p}.credits`)).toLocaleString(locale)} {t('periods.monthlyCredits')}</p>
              <p className="plan-about">{t(`plans.${p}.description`)}</p>
              <a href="https://app.automateflow.chat/accounts/signup/" className={`btn ${p === 'standard' ? 'btn-light' : 'btn-primary'}`}>{t('cta')}</a>
              {list(`plans.${p}.features`)}
            </article>
          ))}
          <article className="plan">
            <h3>{t('enterprise.name')}</h3>
            <p className="price price-text">{t('enterprise.priceLabel')}</p>
            <p className="credits">{t('enterprise.customResources')}</p>
            <p className="plan-about">{t('enterprise.description')}</p>
            <a
              href="https://wa.me/5584981297116?text=Ol%C3%A1%21%20Gostaria%20de%20saber%20mais%20sobre%20o%20plano%20Enterprise."
              target="_blank" rel="noopener noreferrer" className="btn btn-quiet"
            >{t('enterprise.cta')}</a>
            {list('enterprise.features')}
          </article>
        </div>
      </div>
    </section>
  );
}
