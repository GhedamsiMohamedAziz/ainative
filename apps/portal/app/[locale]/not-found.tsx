import { useTranslations } from 'next-intl';

export default function NotFound() {
  const t = useTranslations('shell');
  return (
    <main>
      <h1>{t('notFound.title')}</h1>
    </main>
  );
}
