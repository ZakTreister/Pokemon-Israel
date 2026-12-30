import {Link} from 'react-router-dom';
import {AGGREGATE_ENABLED} from '../features/analytics/aggregateAnalytics';

export default function AnalyticsPrivacyPage(){
 return <div className="container py-8 sm:py-12" dir="rtl">
  <article className="cs-public-card mx-auto max-w-3xl space-y-5 p-5 sm:p-8 text-foreground">
   <h1 className="text-3xl font-bold">פרטיות ומדידת שימוש באתר</h1>
   {AGGREGATE_ENABLED?<><p>קארדסקול מפעילה מדידה מצטברת בעמודי תוכן ציבוריים כדי לשפר את האתר. המדידה העצמאית אינה משתמשת בעוגיות מדידה או במזהי גולשים, ואינה שולחת נתונים ל־Google Analytics.</p>
   <section className="space-y-2"><h2 className="text-xl font-bold">מה נמדד?</h2><p>צפיות בעמודים ציבוריים, מקורות הגעה בקטגוריות קבועות, לחיצות על כפתורים, זמן משוער שבו מדריך מוצג בלשונית גלויה והגעה לסוף מדריך. נשמרים סיכומים יומיים בלבד ללא מסלולי גלישה, שמות, פרטי רישום, כתובות מלאות או מזהי גולשים. לחיצה אינה אישור הרשמה.</p>
   <p>אין מדידה באזור האישי, בדפי ניהול, בכרטיסי רישום או בדפי שחקנים. בקשות רשת דורשות עיבוד טכני של פרטי חיבור לצורך תקשורת ואבטחה; הם אינם חלק מדוחות המדידה. אפשר להשתמש באותות הפרטיות של הדפדפן (Do Not Track או Global Privacy Control) כדי שלא תישלח מדידה.</p></section>
   <section><h2 className="text-xl font-bold">פניות בנושא פרטיות</h2><p>לשאלות על המדידה, לרבות ביחס לקטינים, אפשר לפנות ל־<a className="underline text-primary" href="mailto:adam@cardschool.co.il">adam@cardschool.co.il</a>. הודעה זו עוסקת במדידת שימוש ולא בתנאי הרישום או במדיניות שירותים חיצוניים.</p></section></>:<>
   <p>קארדסקול משתמשת ב־Google Analytics 4, כאשר המדידה מופעלת ורק לאחר אישור, כדי להבין אילו עמודי תוכן מועילים לגולשים, כיצד מגיעים לאתר ואילו קישורים משתמשים בוחרים לפתוח. מטרת המדידה היא שיפור האתר, לא פרסום מותאם אישית.</p>
   <section className="space-y-2"><h2 className="text-xl font-bold">מה נמדד?</h2>
    <p>המדידה כוללת צפייה בעמודים ציבוריים, הגעה לסוף תוכן, משך מעורבות, מקור הגעה מקודד ולחיצה על כפתורים כמו הרשמה או מעבר לוואטסאפ. לחיצה אינה אישור הרשמה.</p>
    <p>Google Analytics משתמשת בעוגיות מדידה ובמזהים טכניים של דפדפן ומכשיר, ועשויה לעבד מידע טכני כגון סוג דפדפן ומיקום כללי. העוגיות נועדו להבחין בין ביקורים; ההסכמה נשמרת בהפעלת הגלישה הנוכחית בלבד.</p>
    <p>לא נשלחים דרך מדידה זו שמות, מספרי טלפון, כתובות דוא״ל, תוכן טפסים, פרטי רישום או מזהי שחקנים. המדידה אינה פועלת באזור האישי, בדפי ניהול, בכרטיסי רישום או בדפי שחקנים. היא אינה מודדת טפסים אצל ספקים חיצוניים.</p>
   </section>
   <section className="space-y-2"><h2 className="text-xl font-bold">בחירה חופשית וקטינים</h2>
    <p>אפשר להמשיך להשתמש באתר בלי לאפשר מדידה. אם אתם מתחת לגיל 18, אל תאשרו בעצמכם; רק הורה או אפוטרופוס רשאי לבחור בהסכמה עבורכם. אין צורך למסור גיל או פרטי זהות.</p>
    <p>אפשר לשנות את הבחירה בכל עת בעמודי התוכן דרך ״הגדרות פרטיות ומדידה״ בתחתית העמוד. בחירה ללא מדידה מפסיקה את המדידה ומסירה את עוגיות המדידה שנוצרו באתר; היא אינה מוחקת כשלעצמה נתונים שכבר התקבלו ב־Google.</p>
   </section>
   <section className="space-y-2"><h2 className="text-xl font-bold">שימוש בנתונים ופניות</h2>
    <p>Google מספקת את שירות המדידה ומעבדת את נתוני השימוש לצורך הפקת דוחות. קארדסקול משתמשת בדוחות לשיפור האתר. מידע נוסף: <a className="underline text-primary" href="https://policies.google.com/technologies/partner-sites?hl=iw" target="_blank" rel="noopener noreferrer">כיצד Google משתמשת במידע מאתרים שמשתמשים בשירותיה</a>.</p>
    <p>לבירורים בנושא המדידה או פרטיות אפשר לפנות לקארדסקול בכתובת <a className="underline text-primary" href="mailto:adam@cardschool.co.il" dir="ltr">adam@cardschool.co.il</a>. הודעה זו מתארת את מדידת השימוש באתר ולא את תנאי הרישום או מדיניות הפרטיות של שירותים חיצוניים.</p>
   </section>
   </>}
   <Link to="/" className="inline-block underline text-primary focus-visible:outline focus-visible:outline-2">חזרה לדף הבית</Link>
  </article>
 </div>;
}
