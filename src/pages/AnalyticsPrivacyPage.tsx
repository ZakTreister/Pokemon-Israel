import {Link} from 'react-router-dom';
import {ANALYTICS_ENABLED} from '../features/analytics/analytics';
import {AGGREGATE_ENABLED} from '../features/analytics/aggregateAnalytics';

export default function AnalyticsPrivacyPage(){
 return <div className="container py-8 sm:py-12" dir="rtl">
  <article className="cs-public-card mx-auto max-w-3xl space-y-5 p-5 sm:p-8 text-foreground">
   <h1 className="text-3xl font-bold">פרטיות ומדידת שימוש באתר</h1>
   {AGGREGATE_ENABLED?<><p>קארדסקול מפעילה מדידה מצטברת בעמודי תוכן ציבוריים כדי לשפר את האתר. המדידה העצמאית אינה משתמשת בעוגיות מדידה או במזהי גולשים, ואינה שולחת נתונים ל־Google Analytics.</p>
   <section className="space-y-2"><h2 className="text-xl font-bold">מה נמדד?</h2><p>צפיות בעמודים ציבוריים, מקורות הגעה בקטגוריות קבועות, לחיצות על כפתורים, זמן משוער שבו מדריך מוצג בלשונית גלויה והגעה לסוף מדריך. נשמרים סיכומים יומיים בלבד ללא מסלולי גלישה, שמות, פרטי רישום, כתובות מלאות או מזהי גולשים. לחיצה אינה אישור הרשמה.</p>
   <p>אין מדידה באזור האישי, בדפי ניהול, בכרטיסי רישום או בדפי שחקנים. אפשר להשתמש באותות הפרטיות של הדפדפן (Do Not Track או Global Privacy Control) כדי שלא תישלח מדידה. הדוחות זמינים למנהלים ולעורכי תוכן מורשים ומשמשים לשיפור האתר בלבד.</p></section>
   <section className="space-y-2"><h2 className="text-xl font-bold">תשתיות האתר ואבטחת מידע</h2><p>האתר משתמש בשירותי האחסון וההגנה של Render ו־Cloudflare. כמו בגלישה רגילה באתר, ספקים אלה מעבדים פרטי חיבור טכניים, כגון כתובת IP, סוג דפדפן ונתיב בקשה, לצורך מסירת התוכן, אבטחה ותפעול תקין. חלק מהפרטים עשויים להישמר ביומני אבטחה ותפעול בהתאם למדיניות הספקים. גם בקשה למערכת המדידה עשויה להופיע בתיעוד תשתיתי כזה; הבקשה נשלחת לנתיב מדידה קבוע, ללא מזהה גולש, עוגיות או כתובת העמוד שממנו נשלחה.</p><p>מערכת הסטטיסטיקות אינה שומרת פרטי חיבור, אינה אוספת או קוראת את יומני התשתית ואינה מקשרת אותם לדוחות המדידה. לפרטים נוספים: <a className="underline text-primary" href="https://render.com/privacy" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות של Render</a> ו־<a className="underline text-primary" href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות של Cloudflare</a>.</p></section>
   </>:null}
   {(!AGGREGATE_ENABLED||ANALYTICS_ENABLED)&&<>
   {AGGREGATE_ENABLED&&<h2 className="text-xl font-bold">מדידה אופציונלית נוספת ב־Google Analytics</h2>}
   <p>קארדסקול משתמשת ב־Google Analytics 4, כאשר המדידה מופעלת ורק לאחר אישור, כדי להבין אילו עמודי תוכן מועילים לגולשים, כיצד מגיעים לאתר ואילו קישורים משתמשים בוחרים לפתוח. מטרת המדידה היא שיפור האתר, לא פרסום מותאם אישית.</p>
   <section className="space-y-2"><h2 className="text-xl font-bold">מה נמדד?</h2>
    <p>המדידה כוללת צפייה בעמודים ציבוריים, הגעה לסוף תוכן, משך מעורבות, מקור הגעה מקודד ולחיצה על כפתורים כמו הרשמה או מעבר לוואטסאפ. לחיצה אינה אישור הרשמה.</p>
    <p>Google Analytics משתמשת בעוגיות מדידה ובמזהים טכניים של דפדפן ומכשיר, ועשויה לעבד מידע טכני כגון סוג דפדפן ומיקום כללי. העוגיות נועדו להבחין בין ביקורים; ההסכמה נשמרת בהפעלת הגלישה הנוכחית בלבד.</p>
    <p>לא נשלחים דרך מדידה זו שמות, מספרי טלפון, כתובות דוא״ל, תוכן טפסים, פרטי רישום או מזהי שחקנים. המדידה אינה פועלת באזור האישי, בדפי ניהול, בכרטיסי רישום או בדפי שחקנים. היא אינה מודדת טפסים אצל ספקים חיצוניים.</p>
   </section>
   <section className="space-y-2"><h2 className="text-xl font-bold">בחירה חופשית וקטינים</h2>
    <p>אפשר להמשיך להשתמש באתר בלי לאפשר Google Analytics. אם אתם מתחת לגיל 18, אל תאשרו בעצמכם; רק הורה או אפוטרופוס רשאי לבחור בהסכמה עבורכם. אין צורך למסור גיל או פרטי זהות.</p>
    <p>אפשר לשנות את הבחירה בכל עת בעמודי התוכן דרך ״{AGGREGATE_ENABLED?'הגדרות מדידה אופציונלית (Google Analytics)':'הגדרות פרטיות ומדידה'}״ בתחתית העמוד. בחירה שלא לאפשר Google Analytics מפסיקה את המדידה של Google ומסירה את עוגיות המדידה שנוצרו באתר; היא אינה מוחקת כשלעצמה נתונים שכבר התקבלו ב־Google.</p>
   </section>
   <section className="space-y-2"><h2 className="text-xl font-bold">שימוש בנתונים ופניות</h2>
    <p>Google מספקת את שירות המדידה ומעבדת את נתוני השימוש לצורך הפקת דוחות. קארדסקול משתמשת בדוחות לשיפור האתר. מידע נוסף: <a className="underline text-primary" href="https://policies.google.com/technologies/partner-sites?hl=iw" target="_blank" rel="noopener noreferrer">כיצד Google משתמשת במידע מאתרים שמשתמשים בשירותיה</a>.</p>

   </section>
   </>}
   {AGGREGATE_ENABLED&&ANALYTICS_ENABLED&&<p>בחירת ההסכמה ל־Google Analytics אינה משנה את המדידה העצמאית המצטברת. הדוחות נפרדים ואינם מחברים את הנתונים בין המערכות.</p>}
   <section><h2 className="text-xl font-bold">פניות בנושא פרטיות</h2><p>לבירורים בנושא המדידה או פרטיות, לרבות ביחס לקטינים, אפשר לפנות לקארדסקול בכתובת <a className="underline text-primary" href="mailto:adam@cardschool.co.il" dir="ltr">adam@cardschool.co.il</a>. הודעה זו מתארת את מדידת השימוש באתר ולא את תנאי הרישום או מדיניות הפרטיות של שירותים חיצוניים.</p></section>
   <Link to="/" className="inline-block underline text-primary focus-visible:outline focus-visible:outline-2">חזרה לדף הבית</Link>
  </article>
 </div>;
}
