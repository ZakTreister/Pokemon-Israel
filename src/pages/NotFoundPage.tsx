import PageBackButton from '../components/ui/PageBackButton';

export default function NotFoundPage() {
  return (
    <div className="container py-16 min-h-[calc(100vh-20rem)]">
      <div className="max-w-md mx-auto text-center">
        <h1 className="text-6xl font-extrabold text-blue-500 mb-4">404</h1>
        <h2 className="text-2xl font-bold text-foreground mb-4">הדף לא נמצא</h2>
        <p className="text-muted-foreground mb-8">
          נראה שהדף שחיפשת לא קיים. אולי כתובת ה-URL שגויה או שהדף הוסר.
        </p>
        <PageBackButton to="/" label="חזרה לדף הבית"/>
      </div>
    </div>
  );
}
