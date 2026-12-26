// שלושת האיורים: מופעי הירח, מהלך השמש (שנת חמה), מיקום כוכבי הלכת.
// כל הצבעים נקראים ממשתני CSS (var) — תואם ערכת הנושא של אוצריא.
"use strict";
window.Sims = (function () {
  const A = window.Astro, AS = window.ASSETS;
  const T = s => (window.I18N ? window.I18N.t(s) : s);
  // מטמון לערכי משתני CSS — getComputedStyle יקר (מכריח חישוב-סגנון).
  // מתאפס רק כשערכת הנושא/הרקע משתנים (clearColorCache).
  // נקרא מ-document.body (ולא מ-documentElement): דריסת פלטת האיור הבהירה
  // מוגדרת על body.ill-light, ו-<html> שמעליו אינו יורש אותה — קריאה מ-<html>
  // הייתה מחזירה תמיד את צבעי הכהה (טקסט לבן) וכך הכיתובים נעלמו ברקע בהיר.
  const _cvCache = Object.create(null);
  const cv = n => {
    let v = _cvCache[n];
    if (v === undefined) v = _cvCache[n] = getComputedStyle(document.body).getPropertyValue(n).trim();
    return v;
  };
  function clearColorCache() { for (const k in _cvCache) delete _cvCache[k]; }
  const $ = id => document.getElementById(id);
  function mkImg(src) { const i = new Image(); i.src = src; return i; }
  const IMG = { sun: mkImg(AS.moon_sun), earth: mkImg(AS.moon_earth), moon: mkImg(AS.moon_moon), moonReal: mkImg(AS.moon_real), globe: mkImg(AS.globe_earth), planets: {} };
  for (const k of ['sun','moon','mercury','venus','mars','jupiter','saturn','uranus','neptune'])
    IMG.planets[k] = mkImg(AS['planet_' + k]);
  // טקסטורת כדור הארץ נטענת אסינכרונית — מבקשים ציור מחדש בסיום הטעינה כדי שלא יישאר הכדור בנפילה
  IMG.globe.onload = () => { try { window.__invalidate && window.__invalidate(); } catch (e) {} };

  // מטמון מידות הקנבס — getBoundingClientRect מכריח layout, ולכן נמדד רק
  // פעם אחת לכל קנבס. מתאפס על שינוי גודל בלבד (clearFitCache מ-ResizeObserver).
  const _fitCache = new Map();
  // מטמון פריסה: במסכים צרים ה-HUD נערם מעל הקנבס, ולכן שומרים מקום אנכי בראשו
  // כדי שהאיור (המרכזי) יצויר מתחתיו ולא יוסתר. מתאפס על שינוי גודל בלבד.
  const _layout = { yearTop: null };
  function clearFitCache() { _fitCache.clear(); _layout.yearTop = null; _hudCache.clear(); }
  // גובה ה-HUD ביחס לראש הבמה (במסכים צרים בלבד); אחרת מחזיר את ברירת המחדל.
  // הסף נקבע לפי רוחב החלון (כמו ה-@media ב-CSS) ולא לפי רוחב הקנבס: רוחב הקנבס
  // (חלון פחות פאנל 312px) יושב לעיתים ממש סביב 760 ומתהפך על reflow זעיר —
  // מה שגרם לפריסה לקפוץ בין מרכוז (top=0) להזחה מתחת ל-HUD עם תחילת ההפעלה.
  function hudInset(canvas, W, fallback) {
    if ((window.innerWidth || W) >= 760) return fallback;   // חלון רחב — פריסה מקורית
    const stage = canvas.parentElement, hud = stage.querySelector('.hud');
    if (!hud) return fallback;
    const sr = stage.getBoundingClientRect();
    return Math.max(fallback, hud.getBoundingClientRect().bottom - sr.top + 8);
  }
  // ── אזור הציור הפנוי מה-HUD ───────────────────────────────────────────
  // ה-HUD צף מעל הקנבס בפינה הימנית-העליונה, ולכן האיור חייב להצטמצם כדי שלא
  // יצויר מתחתיו. במסך רחב שומרים רצועה מימין (בלי לאבד גובה), ובמסך צר —
  // שבו ה-HUD נערם על פני כל הרוחב — שומרים רצועה בראש.
  // mode='below' מכריח את הרצועה העליונה גם במסך רחב (לאיור רחב כלוח השעות).
  // המדידה יקרה (מכריחה layout) ולכן היא נשמרת במטמון ומתאפסת בשינוי גודל.
  const _hudCache = new Map();
  function stageLayout(canvas, W, H, mode) {
    const key = canvas;
    let L = _hudCache.get(key);
    if (L) return L;
    const stage = canvas.parentElement, hud = stage && stage.querySelector('.hud');
    if (!hud) { L = { x: 0, y: 0, w: W, h: H, side: 'none', hudB: 0 }; }
    else {
      const sr = stage.getBoundingClientRect(), hr = hud.getBoundingClientRect();
      // חלונית איור בפינת הבמה (אם יש) יושבת באותו צד עצמו, ולכן הרצועה
      // השמורה נמדדת לפי הרחב שבשניהם
      // (חלונית מוסתרת — display:none — אינה תופסת מקום ומידותיה אפס)
      const ins = stage.querySelector('.stage-inset'), ir = ins && ins.getClientRects().length ? ins.getBoundingClientRect() : null;
      // hudB — תחתית ה-HUD ביחס לבמה; side — הצד שבו הרצועה השמורה. ברצועת צד
      // מצורפים גם גבולות הרצועה (colX, colW): מתחת ל-HUD נותר בה מקום פנוי
      // לחלונית נלווית (כחלון "הירח מכדור הארץ" שבמופעי הירח).
      const hudB = hr.bottom - sr.top;
      if (mode === 'below' || (window.innerWidth || W) < 760) {
        const top = Math.max(0, hudB + 8);
        L = { x: 0, y: top, w: W, h: Math.max(80, H - top), side: 'top', hudB };
      } else if ((hr.left + hr.right) / 2 < (sr.left + sr.right) / 2) {
        // ה-HUD בצד שמאל (פריסת LTR) — האזור הפנוי מימינו
        const reserve = Math.max(0, hr.right - sr.left + 10, ir ? ir.right - sr.left + 10 : 0);
        const x = Math.min(reserve, W - 120);
        L = { x, y: 0, w: Math.max(120, W - reserve), h: H, side: 'left', hudB, colX: 0, colW: x };
      } else {
        // ה-HUD בצד ימין (פריסת RTL) — האזור הפנוי משמאלו
        const reserve = Math.max(0, sr.right - hr.left + 10, ir ? sr.right - ir.left + 10 : 0);
        const w = Math.max(120, W - reserve);
        L = { x: 0, y: 0, w, h: H, side: 'right', hudB, colX: w, colW: W - w };
      }
    }
    _hudCache.set(key, L);
    return L;
  }

  function fit(canvas) {
    let c = _fitCache.get(canvas);
    if (!c) {
      const r = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.max(280, r.width), H = Math.max(240, r.height);
      const ctx = canvas.getContext('2d');
      if (canvas.width !== Math.round(W * dpr)) canvas.width = Math.round(W * dpr);
      if (canvas.height !== Math.round(H * dpr)) canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // נשמר על הקונטקסט בין פריימים
      c = { ctx, W, H };
      _fitCache.set(canvas, c);
    }
    return c;
  }
  function sprite(ctx, im, cx, cy, w, h) {
    if (im.complete && im.naturalWidth) ctx.drawImage(im, cx - w / 2, cy - h / 2, w, h);
    else { ctx.fillStyle = cv('--ill-muted'); ctx.beginPath(); ctx.arc(cx, cy, w / 2, 0, 2 * Math.PI); ctx.fill(); }
  }
  // ── שרשרת הקיבוצים האמיתיים ─────────────────────────────────────────
  // גיל הירח ורגעי החודש נמנים מן הקיבוץ (המולד) האסטרונומי האמיתי, ולא
  // ממולד ממוצע: אורך החודש האמיתי נע בין כ-29.27 לכ-29.83 ימים, והקיבוץ
  // סוטה מן המולד הממוצע עד כי״ד שעות, כפי מהירות הירח במסלולו.
  // חיפוש המופע יקר, ולכן החודש המוצג נשמר במטמון ומחושב מחדש רק כשהרגע
  // המוצג יוצא מגבולותיו.
  const MEAN_LUN = A.SYNODIC;
  const REF_NEW = Date.UTC(2026, 7, 12, 17, 37, 11);   // קיבוץ ידוע — לגיבוי בלבד
  function moonPhaseAfter(deg, ms) {
    try {
      const AE = window.Astronomy;
      const t = AE.SearchMoonPhase(deg, AE.MakeTime(new Date(ms)), 31);
      return t ? t.date.getTime() : null;
    } catch (_) { return null; }
  }
  let _lun = null;                                     // {t0, t1, len} של החודש שבמטמון
  function lunation(ms) {
    if (_lun && ms >= _lun.t0 && ms < _lun.t1) return _lun;
    // בכל חלון של 30 יום יש קיבוץ אחד לפחות, ולכן הראשון שנמצא אינו לאחר ms;
    // משם מדלגים קדימה עד שהחודש שבידינו הוא זה שהרגע המוצג בתוכו
    let t0 = moonPhaseAfter(0, ms - 30 * 86400000), t1 = null;
    if (t0 != null) {
      for (let k = 0; k < 3; k++) {
        t1 = moonPhaseAfter(0, t0 + 86400000);
        if (t1 == null || t1 > ms) break;
        t0 = t1;
      }
    }
    if (t0 == null || t1 == null) {                    // גיבוי: שרשרת ממוצעת מקיבוץ ידוע
      const a = ((((ms - REF_NEW) / 86400000) % MEAN_LUN) + MEAN_LUN) % MEAN_LUN;
      t0 = ms - a * 86400000; t1 = t0 + MEAN_LUN * 86400000;
    }
    _lun = { t0, t1, len: (t1 - t0) / 86400000 };
    return _lun;
  }
  const moonAgeAt = ms => (ms - lunation(ms).t0) / 86400000;
  // זווית המופע האמיתית (0° קיבוץ, 180° ניגוד) מומרת ל״יום שקול״ בחודש ממוצע,
  // כדי שחישובי הציור והתאורה שנבנו על החודש הממוצע יישארו כשהם — ויקבלו
  // מעתה את המופע האמיתי
  function phaseDayAt(ms) {
    try {
      const AE = window.Astronomy;
      return AE.MoonPhase(AE.MakeTime(new Date(ms))) / 360 * MEAN_LUN;
    } catch (_) { return moonAgeAt(ms); }
  }
  // ── שעון המקום הנבחר ──────────────────────────────────────────────────
  // הרגע שבאיור אחד הוא לכל העולם, וכל מקום רואה אותו בשעונו שלו: זמני
  // זריחת הירח ושקיעתו וה"שעה במקום" מוצגים בשעון האזרחי של מקום הצפייה
  // (כולל שעון קיץ). ב"מותאם אישית" — אין אזור זמן ידוע, והשעון מוערך מקו
  // האורך (15 מעלות לשעה), כדרך שנעשה בלשונית מהלך השמש.
  const _placeFmt = Object.create(null);
  function fmtAtPlace(date, loc) {
    if (loc && loc.tz) {
      try {
        const f = _placeFmt[loc.tz] || (_placeFmt[loc.tz] =
          new Intl.DateTimeFormat('he-IL', { timeZone: loc.tz, hour: '2-digit', minute: '2-digit', hour12: false }));
        return f.format(date);
      } catch (e) {}
    }
    const off = Math.round(((loc && loc.lon) || 0) / 15);
    const d = new Date(date.getTime() + off * 3600000);
    return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  }
  const fmtUTC = d => String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  // ── שורות "מקום הצופה" ב-HUD ─────────────────────────────────────────
  // אזור הזמן: ההיסט מ-UTC ברגע המוצג. בעיר מן הרשימה מצוין גם אם נוהג בה
  // באותה עת שעון קיץ (ההיסט גדול מן ההיסט הרגיל של אותה שנה) או שעון רגיל —
  // באזור שאין בו שעון קיץ כלל אין ציון. ב"מותאם אישית" אין אזור זמן ידוע,
  // ומוצג ההיסט המשוער מקו האורך (15 מעלות לשעה) שבו נוקטים שאר החישובים.
  function tzLabel(loc, date) {
    if (loc && loc.tz) {
      const off = tzOffsetHours(loc.tz, date);
      if (off !== null) {
        const y = date.getUTCFullYear();
        const jan = tzOffsetHours(loc.tz, new Date(Date.UTC(y, 0, 1)));
        const jul = tzOffsetHours(loc.tz, new Date(Date.UTC(y, 6, 1)));
        const hasDst = jan !== null && jul !== null && jan !== jul;
        if (!hasDst) return fmtOff(off);
        return fmtOff(off) + ' (' + T(off > Math.min(jan, jul) ? 'שעון קיץ' : 'שעון רגיל') + ')';
      }
    }
    return fmtOff(Math.round(((loc && loc.lon) || 0) / 15));
  }
  const fmtLatD = l => Math.abs(l).toFixed(2) + '° ' + T(l >= 0 ? 'צפון' : 'דרום');
  const fmtLonD = l => Math.abs(l).toFixed(2) + '° ' + T(l >= 0 ? 'מזרח' : 'מערב');
  // ממלא את ארבע שורות מקום הצופה (מקום, קו אורך, קו רוחב, אזור זמן) לפי מזהי
  // הצמתים — משותף לכל הלשוניות שיש בהן מקום צופה (מופעי הירח, מהלך השמש,
  // גלגל המזלות, ליקויי המאורות)
  function hudPlace(ids, loc, date) {
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set(ids.name, T(loc.name || 'מותאם אישית'));
    set(ids.lon, fmtLonD(loc.lon || 0));
    set(ids.lat, fmtLatD(loc.lat || 0));
    set(ids.tz, tzLabel(loc, date));
  }
  // חצות הלילה האזרחי של מקום הצפייה ליממה שהרגע ms בתוכה — תחילת חיפוש
  // זריחת/שקיעת הירח. ההיסט נלקח מאזור הזמן של המקום (וב"מותאם אישית" —
  // מקו האורך), ולא משעון המכשיר: מחשב בישראל שמציג את ניו יורק היה מתחיל
  // את החיפוש ב-17:00–18:00 של היום הקודם בשעון ניו יורק.
  function placeMidnight(ms, loc) {
    let off = loc && loc.tz ? tzOffsetHours(loc.tz, new Date(ms)) : null;
    if (off === null) off = Math.round(((loc && loc.lon) || 0) / 15);
    const wallMid = Math.floor((ms + off * 3600000) / 86400000) * 86400000;
    let utc = wallMid - off * 3600000;
    if (loc && loc.tz) {   // עידון על גבול שעון קיץ: ההיסט בחצות עשוי להיות אחר
      const o2 = tzOffsetHours(loc.tz, new Date(utc));
      if (o2 !== null && o2 !== off) utc = wallMid - o2 * 3600000;
    }
    return utc;
  }
  // זריחת/שקיעת הירח במקום הנבחר, ביממה שמתחילה ב-date (Astronomy Engine; בקירוב)
  function moonRiseSet(date, loc) {
    try {
      const AE = window.Astronomy, obs = new AE.Observer(loc.lat, loc.lon, 0);
      const t = AE.MakeTime(date);
      const r = AE.SearchRiseSet(AE.Body.Moon, obs, +1, t, 1.2);
      const s = AE.SearchRiseSet(AE.Body.Moon, obs, -1, t, 1.2);
      return { rise: r ? fmtAtPlace(r.date, loc) : '—', set: s ? fmtAtPlace(s.date, loc) : '—' };
    } catch (e) { return { rise: '—', set: '—' }; }
  }
  // מיקום הירח והשמש בכיפת השמים מעל המקום הנבחר לרגע נתון (Astronomy Engine)
  function moonSkyPos(date, loc) {
    try {
      const AE = window.Astronomy, obs = new AE.Observer(loc.lat, loc.lon, 0), t = AE.MakeTime(date);
      const eqM = AE.Equator(AE.Body.Moon, t, obs, true, true);
      const hM = AE.Horizon(t, obs, eqM.ra, eqM.dec, 'normal');
      const eqS = AE.Equator(AE.Body.Sun, t, obs, true, true);
      const hS = AE.Horizon(t, obs, eqS.ra, eqS.dec, 'normal');
      return { moon: { az: hM.azimuth, alt: hM.altitude, dec: eqM.dec }, sun: { az: hS.azimuth, alt: hS.altitude, dec: eqS.dec } };
    } catch (e) { return null; }
  }
  // נראות הלבנה ביום (החמה והלבנה שתיהן מעל האופק) — לפי מרחקה מן החמה
  // בכיפה: סמוך לחמה אור הרקיע שסביבה מבליע את הסהר הדק; ברחקה ממנה נראית
  // גם ביום, וכך ברוב ימי החודש. השיעורים בקירוב, מניסיון התצפית: מכ-40°
  // (כשלושה ימים ומעלה מן המולד) — בנקל; 25°–40° — בקושי; פחות — לא בעין.
  // לבנה נמוכה מאוד באופק נבלעת אף היא באור האופק. null — אין זה מצב יום.
  function dayVisibility(pos) {
    if (!pos || pos.sun.alt <= 0 || pos.moon.alt <= 0) return null;
    const r = Math.PI / 180, m = pos.moon, s = pos.sun;
    const cosSep = Math.sin(m.alt * r) * Math.sin(s.alt * r)
      + Math.cos(m.alt * r) * Math.cos(s.alt * r) * Math.cos((m.az - s.az) * r);
    const sep = Math.acos(Math.max(-1, Math.min(1, cosSep))) / r;
    if (sep < 25) return 'hidden';
    if (sep < 40 || m.alt < 4) return 'hard';
    return 'visible';
  }
  const COMPASS8 = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
  const compassName = az => COMPASS8[Math.round((((az % 360) + 360) % 360) / 45) % 8];

  // ── כיוון הצד המואר וקרני הלבנה ──────────────────────────────────────
  // המשנה (ר"ה ב, ו) שואלת את העדים "לפני החמה או לאחר החמה, לצפונה או
  // לדרומה, כמה היה גבוה ולאין היה נוטה" (וברמב"ם פ"ב ה"ד): אמצע הצד המואר
  // פונה אל השמש, והקרניים (הפגימה) — מן השמש והלאה. שני החלונות מציירים כך.
  const ECL_EPS = 23.4392911 * Math.PI / 180;
  const ECL_N = [0, -Math.sin(ECL_EPS), Math.cos(ECL_EPS)];   // קוטב המלקה (J2000, משווני)
  const vdot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const vcross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
  // כיוון הקרניים במפת השמים (מסגרת המלקה): רכיבי הכיוון "מן השמש והלאה" במישור
  // המשיק לכדור השמים במקום הירח — e לעבר המזרח (אורך גדל), n לעבר צפון המלקה —
  // ורוחב הירח במעלות. כשהירח על המלקה (n=0) הקרניים מכוונות למזרח/למערב מדויק;
  // ברוחב צפוני נוטות לצפון ובדרומי לדרום, וככל שהירח קרוב לשמש הנטייה גדולה.
  function moonHorns(date) {
    try {
      const AE = window.Astronomy, t = AE.MakeTime(date);
      const gm = AE.GeoVector(AE.Body.Moon, t, false), gs = AE.GeoVector(AE.Body.Sun, t, false);
      const M = vnorm([gm.x, gm.y, gm.z]), S = vnorm([gs.x, gs.y, gs.z]);
      const east = vnorm(vcross(ECL_N, M)), north = vcross(M, east);
      const d = vdot(S, M), A = vnorm([-(S[0] - d*M[0]), -(S[1] - d*M[1]), -(S[2] - d*M[2])]);
      return { e: vdot(A, east), n: vdot(A, north), lat: AE.EclipticGeoMoon(t).lat };
    } catch (_) { return null; }
  }
  // זווית (במסך) של מרכז הצד המואר בחלון השמים: כיוון השמש מן הירח על כדור
  // השמים, מומר לכיוון בהיטל הכיפה (מרכז=זניט, שפה=אופק; ראו place ב-drawMoonSky)
  // בשקלול קנה המידה הרדיאלי (R/90 למעלה) והמשיקי (rr לרדיאן) של ההיטל.
  // רכיבי כיוון השמש מן הירח במישור המשיק לכדור השמים במקום הירח, במסגרת
  // האופק: cAlt — לעבר הזניט (למעלה), cAz — לעבר האזימוט הגדל (ימינה לצופה
  // הפונה אל הירח). azM — אזימוט הירח ברדיאנים.
  function skyLitComps(pos) {
    const D = Math.PI / 180;
    const azM = pos.moon.az * D, alM = pos.moon.alt * D, azS = pos.sun.az * D, alS = pos.sun.alt * D;
    const M = [Math.sin(azM)*Math.cos(alM), Math.cos(azM)*Math.cos(alM), Math.sin(alM)];
    const S = [Math.sin(azS)*Math.cos(alS), Math.cos(azS)*Math.cos(alS), Math.sin(alS)];
    const eAlt = [-Math.sin(azM)*Math.sin(alM), -Math.cos(azM)*Math.sin(alM), Math.cos(alM)];
    const eAz = [Math.cos(azM), -Math.sin(azM), 0];
    const d = vdot(S, M), St = [S[0]-d*M[0], S[1]-d*M[1], S[2]-d*M[2]];
    return { cAlt: vdot(St, eAlt), cAz: vdot(St, eAz), azM };
  }
  // "לאין היה נוטה" כפי שרואה העין — הקרניים (מן השמש והלאה) ביחס לזניט ולאופק:
  // למעלה/למטה וכמה מעלות לצפון/לדרום/למזרח/למערב (או להפך כשהן קרובות לאופקי).
  // זו הנטייה שמצייר חלון "הירח בשמים", ושונה מן הנטייה מקו המלקה — שהמלקה
  // עצמה נוטה לאופק לפי המקום, העונה והשעה. חל רק כשהירח מעל האופק.
  function skyHornLabel(pos) {
    if (!pos || pos.moon.alt <= 0) return T('מתחת לאופק');
    const c = skyLitComps(pos), u = -c.cAlt, a = -c.cAz;
    // כיוון הרכיב האופקי במצפן: eAz פונה לאזימוט הירח + 90°
    const sgn = a >= 0 ? 1 : -1, eastC = sgn * Math.cos(c.azM), northC = -sgn * Math.sin(c.azM);
    const side = T(Math.abs(northC) >= Math.abs(eastC) ? (northC >= 0 ? 'לצפון' : 'לדרום') : (eastC >= 0 ? 'למזרח' : 'למערב'));
    // כשהקרניים פונות בעיקרן למעלה/למטה — עמן בסוגריים רוח האופק שאליה מוליך
    // ה"למעלה": האופק שמנגד לירח (למטה — האופק שתחתיו), כלשון העדות "למעלה
    // כנגד מזרח, נוטות לדרום". עומד בפני עצמו, בלי תלות בפירוש הרמב"ם
    // (ramHornLabel עוקב אחר קו הפגימה עצמו על העיגול הגדול)
    const vert = T(u >= 0 ? 'למעלה' : 'למטה');
    const D = 180 / Math.PI;
    if (Math.abs(u) >= Math.abs(a)) {
      const tilt = Math.atan2(Math.abs(a), Math.abs(u)) * D;
      const vertRam = vert + ' (' + T('כנגד') + ' ' + T(compassName(pos.moon.az + (u >= 0 ? 180 : 0))) + ')';
      return tilt < 0.5 ? vertRam + ' ' + T('מדויק') : vertRam + ' · ' + tilt.toFixed(0) + '° ' + side;
    }
    const tilt = Math.atan2(Math.abs(u), Math.abs(a)) * D;
    return tilt < 0.5 ? side + ' ' + T('מדויק') : side + ' · ' + tilt.toFixed(0) + '° ' + vert;
  }
  // רוח הפגימה כלשון הרמב"ם (פי"ט הי"ב–הי"ד): מושכים את כיוון הפגימה מן הירח
  // על פני כיפת השמים (עיגול גדול) עד שהוא פוגע באופק, ורוח האופק שם היא
  // "הרוח שכנגדה פונה הפגימה". פגימה הפונה ישר למעלה עוברת בזניט ומגיעה לאופק
  // שמנגד לירח — סהר השוקע במערב "פגימתו כנגד מזרח", השוקע בין מערב לצפון —
  // "נוטה מכנגד מזרח כנגד דרום"; פגימה הנשענת הצידה מגיעה לאופק במקום מוסט.
  // זו רוח האופק, ולא הצד שאליו נשענת הפגימה מן הקו האנכי (שורת הנטייה לעין).
  function ramHornLabel(pos) {
    if (!pos || pos.moon.alt <= 0) return T('מתחת לאופק');
    return hornCompass(pos);
  }
  function hornCompass(pos) {
    const c = skyLitComps(pos), u = -c.cAlt, a = -c.cAz, D = Math.PI / 180;
    const azM = c.azM, alM = pos.moon.alt * D;
    const M = [Math.sin(azM)*Math.cos(alM), Math.cos(azM)*Math.cos(alM), Math.sin(alM)];
    const eAlt = [-Math.sin(azM)*Math.sin(alM), -Math.cos(azM)*Math.sin(alM), Math.cos(alM)];
    const eAz = [Math.cos(azM), -Math.sin(azM), 0];
    const Hd = vnorm([u*eAlt[0] + a*eAz[0], u*eAlt[1] + a*eAz[1], u*eAlt[2] + a*eAz[2]]);
    // P(θ) = M·cosθ + Hd·sinθ על העיגול הגדול; האופק — z=0, θ ב-(0,π)
    let th = Math.atan2(-M[2], Hd[2]); if (th <= 0) th += Math.PI;
    const P = [M[0]*Math.cos(th) + Hd[0]*Math.sin(th), M[1]*Math.cos(th) + Hd[1]*Math.sin(th)];
    return T('כנגד') + ' ' + T(compassName(Math.atan2(P[0], P[1]) / D));
  }
  function skyLitAngle(pos, R) {
    const { cAlt, cAz, azM } = skyLitComps(pos);
    const rr = (90 - Math.max(pos.moon.alt, 0)) / 90 * R, kr = 2 * R / Math.PI;
    const dx = kr*cAlt*Math.sin(azM) - rr*cAz*Math.cos(azM);
    const dy = kr*cAlt*Math.cos(azM) + rr*cAz*Math.sin(azM);
    return Math.atan2(dy, dx);
  }

  // צבע השמים בכיפה לפי גובה השמש ומקומה: ביום תכלת (כהה בזנית ובהיר באופק),
  // בלילה שחור, ובין השמשות — זוהר אדמדם באופק בצד השמש (במערב אחר השקיעה,
  // במזרח לפני הזריחה; ובקיץ ובחורף נוטה צפונה או דרומה עם מקום השמש), והכיפה
  // מתכהה ככל שמתרחקים ממנו. קירוב חזותי — לא מודל פיזיקלי של פיזור האור.
  // מצויר בתמונה קטנה (64×64) המוגדלת ומוחלקת אל הכיפה; במטמון לפי מקום השמש.
  const SKY_N = 64;
  let _skyCv = null, _skyKey = '';
  function skyImage(sAlt, sAz) {
    const key = sAlt.toFixed(1) + '|' + sAz.toFixed(0);
    if (_skyCv && _skyKey === key) return _skyCv;
    if (!_skyCv) { _skyCv = document.createElement('canvas'); _skyCv.width = _skyCv.height = SKY_N; }
    _skyKey = key;
    const c2 = _skyCv.getContext('2d'), img = c2.createImageData(SKY_N, SKY_N), px = img.data;
    const D = Math.PI / 180, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const S = [Math.sin(sAz * D) * Math.cos(sAlt * D), Math.cos(sAz * D) * Math.cos(sAlt * D), Math.sin(sAlt * D)];
    const bright = Math.pow(ss(-18, 5, sAlt), 1.5);         // עוצמת אור היום
    const tw = Math.exp(-Math.pow((sAlt + 3) / 7, 2));      // עוצמת בין השמשות (שיאה כ-3° מתחת לאופק)
    const red = ss(3, -6, sAlt);                             // ככל שהשמש שוקעת — הזוהר אדמדם יותר
    for (let j = 0; j < SKY_N; j++) for (let i = 0; i < SKY_N; i++) {
      const dx = (i + 0.5) / SKY_N * 2 - 1, dy = (j + 0.5) / SKY_N * 2 - 1;
      const rr = Math.min(1, Math.hypot(dx, dy)), alt = (1 - rr) * 90 * D, az = Math.atan2(-dx, -dy);
      const cosG = Math.sin(az) * Math.cos(alt) * S[0] + Math.cos(az) * Math.cos(alt) * S[1] + Math.sin(alt) * S[2];
      const g = Math.acos(Math.max(-1, Math.min(1, cosG))) / D;   // המרחק מן השמש במעלות
      const low = Math.pow(rr, 2.5);                               // קרבה לאופק
      // תכלת היום — כהה בזנית, בהירה ולבנבנה באופק; בין השמשות מתכהה הרחק מן השמש
      const b = bright * (1 - tw * 0.55 * (1 - Math.exp(-Math.pow(g / 70, 2))));
      let r = 4 + (40 + 130 * low - 4) * b, gg = 6 + (110 + 95 * low - 6) * b, bb = 14 + (215 + 20 * low - 14) * b;
      // זוהר השקיעה/הזריחה — צמוד לאופק ובצד השמש
      const glow = Math.min(0.9, tw * Math.exp(-Math.pow(g / 40, 2)) * Math.pow(rr, 3) * 1.25);
      const gr = 255, gG = 150 - 80 * red, gB = 70 - 30 * red;
      r += (gr - r) * glow; gg += (gG - gg) * glow; bb += (gB - bb) * glow;
      const k = (j * SKY_N + i) * 4;
      px[k] = r; px[k + 1] = gg; px[k + 2] = bb; px[k + 3] = 255;
    }
    c2.putImageData(img, 0, 0);
    return _skyCv;
  }
  // תווית בתוך הכיפה — על רקע כהה, שתהא קריאה על תכלת היום ועל שחור הלילה
  function skyTag(ctx, txt, x, y) {
    ctx.font = '9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(txt).width + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - w / 2, y - 7, w, 14);
    ctx.fillStyle = '#e8ecf4'; ctx.fillText(txt, x, y);
  }

  // חלון תצפית השמים: עיגול כיפת השמים (כמו בלשונית כוכבי הלכת) ובו הירח
  // במיקומו הנוכחי ובצורתו הנראית, והשמש להקשר. מרכז העיגול = זניט,
  // השפה = האופק; מזרח משמאל (מבט אל-על, כבלשונית כוכבי הלכת).
  // placeName — שם מקום הצפייה הנבחר, לכותרת החלון.
  function drawMoonSky(ctx, cx, cy, R, pos, day, placeName) {
    if (pos) {                      // צבע השמים לשעה ולמקום
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(skyImage(pos.sun.alt, pos.sun.az), cx - R, cy - R, 2 * R, 2 * R);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(220,230,255,0.22)'; ctx.lineWidth = 1;
    for (const alt of [30, 60]) {
      const rr = (90 - alt) / 90 * R;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.strokeStyle = cv('--ill-horizon'); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(T('צפון'), cx, cy - R - 8); ctx.fillText(T('דרום'), cx, cy + R + 8);
    ctx.fillText(T('מזרח'), cx - R - 14, cy); ctx.fillText(T('מערב'), cx + R + 14, cy);
    ctx.fillStyle = cv('--ill-muted'); ctx.font = '10px sans-serif';
    ctx.fillText(T('הירח בשמים') + ' — ' + T(placeName || 'ירושלים'), cx, cy - R - 22);
    // מבט מלמטה אל הרקיע הוא תמונת ראי של מפת הארץ — צפון למעלה ומזרח משמאל,
    // ולא מימין; הכיתוב מונע לקרוא את העיגול כמפה במבט מלמעלה
    ctx.font = '9px sans-serif';
    ctx.fillText(T('מבט אל-על, הראש לצפון'), cx, cy + R + 20);
    if (!pos) return;
    const place = o => {
      const rr = (90 - Math.max(o.alt, 0)) / 90 * R, a = o.az * Math.PI / 180;
      return { x: cx - rr * Math.sin(a), y: cy - rr * Math.cos(a) };
    };
    // גוף מתחת לאופק מוצמד לשפת האופק בכיוונו (אזימוט) — אך עמוק מתחת לאופק,
    // ליד הנדיר, האזימוט מתהפך במהירות והגוף המוצמד "רץ" לאורך השפה פי עשרות
    // מקצבו האמיתי. לכן עמוק מן הסף הוא מוסתר, ורק סמוך לזריחה/שקיעה נראה בשפה.
    const HIDE_ALT = -14;
    // השמש — להקשר (עמומה מתחת לאופק); הקרבה לירח מסבירה מתי הסהר נראה
    if (pos.sun.alt > HIDE_ALT) {
      const ps = place(pos.sun);
      ctx.globalAlpha = pos.sun.alt > 0 ? 0.95 : 0.3;
      sprite(ctx, IMG.sun, ps.x, ps.y, 15, 15);
      ctx.globalAlpha = 1;
    }
    // הירח בצורתו הנראית; מעט מתחת לאופק — עמום, על שפת האופק בכיוונו
    const pm = place(pos.moon);
    if (pos.moon.alt > HIDE_ALT) {
      ctx.globalAlpha = pos.moon.alt > 0 ? 1 : 0.35;
      drawPhase(ctx, pm.x, pm.y, 9, day, skyLitAngle(pos, R));   // הצד המואר אל השמש
      ctx.globalAlpha = 1;
    }
    // הכיתוב נוקב בשם הירח — השמש מצוירת באותה כיפה, ו"מתחת לאופק" סתם
    // נקרא כאילו נאמר עליה (משוב משתמשים: "ב-2 אחה"צ השמש מתחת לאופק")
    if (pos.moon.alt <= 0) {
      if (pos.moon.alt > HIDE_ALT) {
        ctx.fillStyle = cv('--ill-muted'); ctx.font = '9px sans-serif';
        ctx.fillText(T('הירח מתחת לאופק'), pm.x, pm.y + 17);
      } else skyTag(ctx, T('הירח מתחת לאופק'), cx, cy);
    } else if (pos.sun.alt > 0) {
      // הלבנה מעל האופק והחמה זורחת — נראותה תלויה במרחקה מן החמה
      const vis = dayVisibility(pos);
      ctx.fillStyle = cv('--ill-muted'); ctx.font = '9px sans-serif';
      ctx.fillText(T(vis === 'hidden' ? 'אור יום — אינה נראית לעין'
        : vis === 'hard' ? 'אור יום — נראית בקושי' : 'נראית גם באור היום'), cx, cy + R + 32);
    }
  }

  // שורת הסבר עדינה (ללא רקע) למעלה — מוצגת בזמן השהיה
  function drawHint(ctx, W, txt = T('לחצו ▶ הפעל כדי להניע את הסיבוב')) {
    ctx.fillStyle = cv('--ill-muted'); ctx.font = '12px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(T(txt), W / 2, 8);
  }
  // נקודת ייחוס לנפילה הסכמטית — שוויון אביב (תקופת ניסן) 20.3.2000 07:35 UT
  const SPRING_REF = Date.UTC(2000, 2, 20, 7, 35, 0);
  // מחזור השנה המוצג — אסטרונומי כולו (Astronomy Engine): מתקופת ניסן האמיתית
  // (שוויון האביב) האחרונה ועד הבאה. "יום 0" הוא רגע התקופה עצמו, אורך השנה
  // הוא המרווח האמיתי בין שני השוויונים (כ-365.2424 יום), ו-tek הם ימי ארבע
  // התקופות האמיתיות במחזור — שאינן רבעים שווים, שהעונות אינן שוות באורכן
  // (המסלול אליפטי — הארץ איטית ברחקה, וקיץ הצפון ארוך מחורפו): תשרי נופלת
  // כ-4 ימים אחרי רבע שנת שמואל הסכמטי. כשהמנוע אינו זמין — נפילה למחזור
  // הסכמטי (שנת שמואל של 365.25 יום המעוגנת בשוויון האביב של 2000, tek=null).
  // המחזור המוצג נקבע ב"שנת עוגן" — השנה הלועזית שבה חלה תקופת ניסן הפותחת
  // אותו. ברירת המחדל היא המחזור שהרגע הנוכחי בתוכו, והוא מתחלף מאליו בהגיע
  // תקופת ניסן הבאה (auto); בחירת תאריך או קפיצה לתקופה מעגנים אותו לשנה
  // שבחרו — בין YEAR_MIN ל-YEAR_MAX. (עד 1.2.10 הוצג המחזור הנוכחי בלבד.)
  const YEAR_MIN = 1000, YEAR_MAX = 2240;   // 2240 — שנת ה׳ו׳ אלפים (תשרי 6000 ≈ ספטמבר 2239)
  const _spans = Object.create(null);
  let _anchorY = null, _autoSpan = true;
  function spanOf(y) {
    if (_spans[y]) return _spans[y];
    try {
      const AE = window.Astronomy;
      const s = AE.Seasons(y);
      const start = s.mar_equinox.date.getTime();
      const end = AE.Seasons(y + 1).mar_equinox.date.getTime();
      const d = t => (t.date.getTime() - start) / 86400000;
      return (_spans[y] = { y, start, end, days: (end - start) / 86400000,
                            tek: [0, d(s.jun_solstice), d(s.sep_equinox), d(s.dec_solstice)] });
    } catch (e) {
      // נפילה סכמטית: מחזור שנת שמואל המעוגן בשוויון 2000, הקרוב לשנת העוגן
      const cyc = A.SOLAR_YEAR * 86400000;
      const start = SPRING_REF + Math.round((Date.UTC(y, 2, 20, 7, 35) - SPRING_REF) / cyc) * cyc;
      return { y, start, end: start + cyc, days: A.SOLAR_YEAR, tek: null };   // לא נשמר — שהמנוע ינוסה שוב
    }
  }
  // שנת העוגן שמחזורה מכיל את הרגע t
  function anchorFor(t) {
    const y = new Date(t).getUTCFullYear();
    return spanOf(y).start > t ? y - 1 : y;
  }
  function setAnchor(y, auto) {
    _anchorY = Math.max(YEAR_MIN, Math.min(YEAR_MAX, y));
    _autoSpan = !!auto;
  }
  function yearSpan() {
    if (_anchorY === null || (_autoSpan && Date.now() >= spanOf(_anchorY).end))
      setAnchor(anchorFor(Date.now()), true);
    return spanOf(_anchorY);
  }
  // רגע נתון → יום בשנת החמה ושעון אזרחי במקום (היסט off שעות). המחזור
  // המוצג מוחלף לזה שהרגע בתוכו. כשהיום האזרחי המקומי שונה מיום ה-UTC
  // מוסטים יום ושעה יחדיו — instant() בונה את הרגע מן התאריך ומן השעון, והוא
  // נשמר במדויק.
  function placeInstant(t, off, auto) {
    let hour = ((t / 3600000) % 24 + 24) % 24 + off, shift = 0;
    if (hour >= 24) { hour -= 24; shift = 1; } else if (hour < 0) { hour += 24; shift = -1; }
    setAnchor(anchorFor(t), auto);
    let s = yearSpan(), dayY = (t - s.start) / 86400000 + shift;
    if (dayY < 0 && s.y > YEAR_MIN) { setAnchor(s.y - 1, auto); s = yearSpan(); dayY = (t - s.start) / 86400000 + shift; }
    else if (dayY >= s.days && s.y < YEAR_MAX) { setAnchor(s.y + 1, auto); s = yearSpan(); dayY = (t - s.start) / 86400000 + shift; }
    return { dayY, hour };
  }
  // רגע התקופה האמיתי שבמחזור השנה המוצג. i: 0=ניסן (שוויון מרץ), 1=תמוז,
  // 2=תשרי, 3=טבת. null כשהמנוע אינו זמין — ואז הלחצנים נופלים לרבעים הסכמטיים.
  function tekufaMoment(i, y) {
    const s = y === undefined ? yearSpan() : spanOf(y);
    return s.tek ? new Date(s.start + s.tek[i] * 86400000) : null;
  }
  // היסט אזור הזמן (שעות) לתאריך נתון — כולל שעון קיץ, מנתוני ה-IANA של הדפדפן.
  // מוחזר null כשאין אזור זמן ידוע (מיקום "מותאם אישית") — ואז מעריכים לפי קו האורך.
  const _tzCache = Object.create(null);
  function tzOffsetHours(tz, date) {
    if (!tz) return null;
    const key = tz + '|' + Math.floor(date.getTime() / 86400000);
    if (_tzCache[key] !== undefined) return _tzCache[key];
    let v = null;
    try {
      const dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const p = {}; for (const x of dtf.formatToParts(date)) p[x.type] = x.value;
      const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
      v = Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000) / 60;
    } catch (e) { v = null; }
    return (_tzCache[key] = v);
  }
  // ── זמני היום מלוח אוצריא ────────────────────────────────────────────
  // calendar.getDailyTimes (הרשאת calendar.read) מחזיר את הזמנים המדויקים
  // (kosher_dart) לתאריך ולעיר הנבחרים בלוח שבאפליקציה. הערכים מגיעים בפורמט
  // "⁦HH:MM.⁩" — עטופים ב-LTR isolate ועם סימן שניות בסופם — ולכן מנוקים לתצוגה.
  const cleanZman = s => typeof s === 'string' ? s.replace(/[⁦⁩]/g, '').replace(/[.:]$/, '') : '';
  // הכרטיס דורש אוצריא 0.9.97+ (calendar.getCities ו-getDailyTimes עם
  // {date, city} — ראו minAppVersion במניפסט): הזמנים עוקבים אחרי התאריך
  // שבאיור, ובורר הערים נפתח על העיר הנבחרת באפליקציה. שינוי עיר באפליקציה
  // מעדכן את הכרטיס בזמן אמת (calendar.city_changed, ובגיבוי — settings.changed).
  const otz = { ready: false, city: null, followApp: true };
  async function loadOtzariaTimes() {
    const card = $('y_otzCard');
    if (!card || typeof window.Otzaria === 'undefined') return;
    try {
      const g = async (m, a) => { const r = await Otzaria.call(m, a || {}); return r && r.success ? r.data : null; };
      // אתחול חד-פעמי: אכלוס בורר הערים (מקובצות לפי מדינה), ברירת מחדל —
      // העיר הנבחרת באפליקציה
      if (!otz.ready) {
        const cities = await g('calendar.getCities');
        if (!Array.isArray(cities) || !cities.length) return;   // מחוץ לאוצריא — מוסתר
        const groups = {};
        for (const c of cities) (groups[c.country] = groups[c.country] || []).push(c.name);
        $('yo_city').innerHTML = Object.entries(groups).map(([gr, names]) =>
          `<optgroup label="${gr}">` + names.map(n => `<option>${n}</option>`).join('') + '</optgroup>').join('');
        // key-selected-city הוא המפתח שבו אוצריא שומרת את עיר הלוח
        // (settings_repository.dart); הקריאה דורשת את ההרשאה settings.read.
        const cur = await g('settings.get', { key: 'key-selected-city' });
        $('yo_city').value = cur || '';
        // גיבוי אם ההרשאה חסרה או שהמפתח ריק — ירושלים, לא העיר הראשונה ברשימה
        if (!$('yo_city').value) $('yo_city').value = 'ירושלים';
        if (!$('yo_city').value) $('yo_city').value = cities[0].name;
        otz.city = $('yo_city').value;
        $('yo_cityRow').style.display = '';
        otz.ready = true;
      }
      const d = dayYToDate(year.dayY);
      const times = await g('calendar.getDailyTimes', { date: d.toISOString().slice(0, 10), city: otz.city });
      if (!times || typeof times !== 'object') return;
      $('yo_cityName').textContent = otz.city || '—';
      $('yo_date').textContent = d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.' + d.getUTCFullYear();
      const put = (id, key) => { $(id).textContent = cleanZman(times[key]) || '—'; };
      put('yo_riseSea', 'seaLevelSunrise'); put('yo_rise', 'sunrise');
      put('yo_setSea', 'seaLevelSunset');   put('yo_set', 'sunset');
      put('yo_noon', 'chatzos');            put('yo_midnight', 'chatzosLayla');
      otz.shownFor = d.toISOString().slice(0, 10);
      syncOtzRefreshBtn(d);
      card.style.display = '';
    } catch (e) {}
  }
  // כפתור "רענן מהלוח" מוצג רק כשהכרטיס אינו מסונכרן עם תאריך האיור:
  // גרירת מחוון היום וריצת האנימציה אינן קוראות ללוח בכל שינוי (עשרות
  // קריאות בגרירה אחת), וגם קריאה שנכשלה משאירה את הכרטיס מאחור. בכל
  // שאר המסלולים הכרטיס מתעדכן מאליו — והכפתור מיותר ומוסתר.
  function syncOtzRefreshBtn(d) {
    if (!otz.ready) return;
    const stale = d.toISOString().slice(0, 10) !== otz.shownFor;
    const b = $('yo_refresh');
    if ((b.style.display === 'none') === stale) b.style.display = stale ? '' : 'none';
  }
  // שינוי העיר באפליקציה משתקף בזמן אמת — כל עוד המשתמש לא בחר עיר אחרת בכרטיס
  function applyAppCity(name) {
    if (!otz.ready || !otz.followApp || !name || name === otz.city) return;
    $('yo_city').value = name;
    if ($('yo_city').value === name) { otz.city = name; loadOtzariaTimes(); }
  }
  // קריאת העיר הנבחרת בלוח היישר מן ההגדרות — הן לרענון יזום והן כגיבוי
  // לאירועים: מחזירה את השם או null אם ההרשאה חסרה / מחוץ לאוצריא.
  async function fetchAppCity() {
    try {
      const r = await Otzaria.call('settings.get', { key: 'key-selected-city' });
      if (r && r.success && r.data) return r.data;
    } catch (e) {}
    return null;
  }
  if (typeof window.Otzaria !== 'undefined' && Otzaria.on) {
    try {
      Otzaria.on('calendar.city_changed', payload =>
        applyAppCity(payload && (payload.city || payload.name)));
      // גיבוי: גרסאות אוצריא שאינן משדרות calendar.city_changed (או משדרות
      // אותו במבנה אחר) עדיין כותבות את עיר הלוח להגדרות תחת key-selected-city
      // (settings_repository.dart) — והכתיבה מפיצה settings.changed, שאליו
      // התוסף כבר מנוי (עדכון שפה חי). כשהערך אינו בגוף האירוע — נשלף בקריאה.
      Otzaria.on('settings.changed', async p => {
        if (!p || p.key !== 'key-selected-city') return;
        applyAppCity(p.value || await fetchAppCity());
      });
    } catch (e) {}
  }

  // משוואת הזמן (שעות) — ההפרש בין השמש האמיתית לשמש הממוצעת (קירוב סטנדרטי)
  function equationOfTime(dateUTC) {
    const N = (Date.UTC(dateUTC.getUTCFullYear(), dateUTC.getUTCMonth(), dateUTC.getUTCDate())
             - Date.UTC(dateUTC.getUTCFullYear(), 0, 0)) / 86400000;
    const B = 2 * Math.PI * (N - 81) / 364;
    return (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) / 60;
  }
  // יום בשנת החמה מתאריך לועזי מלא (נדגם בצהרי היום, UTC) — המחזור המוצג
  // מוחלף לשנת החמה שהתאריך בתוכה. השנה מוגבלת ל-YEAR_MIN..YEAR_MAX.
  function dayYFromDate(Y, M, D) {
    Y = Math.max(YEAR_MIN, Math.min(YEAR_MAX, Math.round(Y)));
    const t = Date.UTC(Y, M - 1, D, 12);
    setAnchor(anchorFor(t), false);
    return { dayY: (t - yearSpan().start) / 86400000, year: Y };
  }
  // תאריך לועזי מיום בשנת החמה המוצגת
  const GREG_MONTHS = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
  function dayYToDate(dayY) {
    return new Date(yearSpan().start + dayY * 86400000);
  }
  function dayYToDateLabel(dayY) {
    const d = dayYToDate(dayY);
    return window.I18N && window.I18N.active
      ? T(GREG_MONTHS[d.getUTCMonth()]) + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear()
      : d.getUTCDate() + ' ב' + GREG_MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  // ════════════════ מופעי הירח ════════════════
  // מקור האמת של האיור הוא רגע אמיתי (t, מילישניות) — ולא גיל הירח בלבד:
  // כך יש לכל מצב תאריך ושעה של ממש, וכפתורי ג׳/ז׳ מן המולד קופצים אל הרגע
  // האמיתי בחודש, שרואים בו שהוא יום או לילה. day נגזר מ-t בכל ציור.
  const moon = {
    t: Date.now(), day: 0, phase: 0, speed: 2, playing: false, hintDone: false, _bound: false,
    // מקום הצפייה — קובע את חלון "הירח בשמים", את מיקום הירח ואת זמני
    // זריחתו ושקיעתו (המוצגים בשעון האזרחי של אותו מקום). המופע עצמו ואחוז
    // ההארה כמעט שווים בכל העולם, אך שעת הראייה והמקום בשמים תלויי מקום —
    // וזה עיקרו של קידוש החודש על פי הראייה.
    loc: { lat: 31.78, lon: 35.24, tz: 'Asia/Jerusalem', name: 'ירושלים' },
    step(dt) { if (this.playing) this.t += this.speed * dt * 86400000; },
    // תחילת החודש המוצג — רגע הקיבוץ האמיתי שהרגע הנוכחי בתוך חודשו.
    // נגזר מ-t עצמו, ולכן החודש מתחלף רק כש-t חוצה קיבוץ (הפעלה, תאריך ידני,
    // "הירח היום") או בכפתורי החודש הקודם/הבא — לא בלחיצות על רגעי החודש.
    _monthT0() { return lunation(this.t).t0; },
    draw() {
      this.day = moonAgeAt(this.t);
      this.phase = phaseDayAt(this.t);
      const simDate = new Date(this.t);
      const { ctx, W, H } = fit($('moonCanvas'));
      ctx.clearRect(0, 0, W, H);
      // עדכון ה-HUD תחילה: stageLayout מודד את גובה ה-HUD, ולכן יש לעדכן את תוכנו
      // (שאורכו משתנה לפי המופע) לפני המדידה — אחרת הפריים הראשון נמדד
      // לפי ערכי ברירת המחדל שב-HTML, ומדידה-מחדש מאוחרת מקפיצה את האיור.
      // אחוז ההארה — מזווית המופע התלת-ממדית המלאה (Illumination), לא מהקירוב
      // שעל הפרש האורך האקליפטי בלבד (הפרש של עד ~0.2 נקודת אחוז — בעיקר בשל
      // רוחב הירח מן המלקה); כך גם המבט התלת-ממדי (system3d), והתצוגות שוות.
      // נפילה לקירוב המושגי כשהמנוע אינו זמין.
      let pct;
      try {
        const AE = window.Astronomy;
        pct = Math.round(AE.Illumination(AE.Body.Moon, AE.MakeTime(simDate)).phase_fraction * 100);
      } catch (_) { pct = Math.round(A.moonIllum(this.phase) * 100); }
      $('m_day').textContent = Math.floor(this.day) + 1;
      $('m_pct').textContent = pct + '%';
      // מרחק הירח מהשמש במעלות (הפרש האורך האקליפטי — "האורך הראשון" של
      // הרמב"ם פי"ז) — הוא הקובע את ראיית הלבנה החדשה: בתשע מעלות או פחות
      // אי אפשר שתיראה, ובחמש עשרה ודאי תיראה (רמב"ם פי"ז ה"ג); ובעל המאור
      // (ר"ה כ' ע"ב) נתן שיעור י"ב מעלות. עד הניגוד הירח ממזרח לשמש, ומשם
      // ואילך ממערב לה. phase נגזר מ-AE.MoonPhase, וההמרה חזרה למעלות מדויקת.
      const eDeg = (this.phase / MEAN_LUN) * 360;
      const eDist = eDeg <= 180 ? eDeg : 360 - eDeg;
      $('m_elong').textContent = eDist.toFixed(1) + '° ' + T(eDeg <= 180 ? 'ממזרח לשמש' : 'ממערב לשמש');
      $('m_phase').textContent = T(A.moonPhaseLabel(this.phase));
      // רוחב הירח ונטיית הקרניים — "לצפונה או לדרומה... ולאין היה נוטה" (ר"ה ב, ו)
      const horns = moonHorns(simDate);
      const pos = moonSkyPos(simDate, this.loc);
      // נטיית הירח — מרחקו מקו המשווה השמימי צפונה או דרומה (הנטייה שבחשבון
      // הרמב"ם פי"ט: נטיית מקומו במזלות ועמה רוחבו), ולידה כמה הוא צפוני או
      // דרומי לשמש — היא "לצפונה או לדרומה" ששואלים את העדים
      const md = $('m_decl');
      if (!pos) md.textContent = '—';
      else {
        const dm = pos.moon.dec, rel = dm - pos.sun.dec;
        md.textContent = Math.abs(dm).toFixed(1) + '° ' + T(dm >= 0 ? 'צפונית' : 'דרומית')
          + ' · ' + Math.abs(rel).toFixed(1) + '° ' + T(rel >= 0 ? 'צפונה לשמש' : 'דרומה לשמש');
      }
      $('m_mlat').textContent = !horns ? '—'
        : Math.abs(horns.lat).toFixed(2) + '° ' + T(horns.lat >= 0 ? 'צפוני' : 'דרומי');
      $('m_hornSky').textContent = skyHornLabel(pos);
      $('m_hornRam').textContent = ramHornLabel(pos);
      // "קרניים" — בסהר בלבד; משהירח גיבן — "פגימה"; ובירח מלא אין פגימה והשורות נשמטות
      const crescent = pct < 50;
      // ביום, כשהלבנה סמוכה לחמה ואינה נראית לעין, אין בנטייה צורך (כל עניינה
      // לחקירת העדים) — השורות נשמטות
      const dayHidden = dayVisibility(pos) === 'hidden';
      for (const id of ['m_hornSkyRow', 'm_hornRamRow']) $(id).style.display = pct >= 100 || dayHidden ? 'none' : '';
      $('m_hornSkyLbl').textContent = T(crescent ? 'נטיית הקרניים לעין (מהאופק)' : 'נטיית הפגימה לעין (מהאופק)');
      // תאריך, תאריך עברי ושעה של הרגע המוצג — כבשאר הלשוניות
      $('m_date').textContent = simDate.toLocaleDateString(window.I18N ? window.I18N.dateLocale : 'he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
      // התווית מבטיחה "שעה באופק ירושלים" — מוצמד לאזור הזמן של ירושלים גם
      // כשהמכשיר מכוון לאזור אחר (כך ניתן להשוות מולדות מול הלוחות)
      $('m_clock').textContent = fmtAtPlace(simDate, { tz: 'Asia/Jerusalem', lon: 35.24 });
      $('m_utc').textContent = fmtUTC(simDate);
      // התאריך העברי מחושב אסינכרונית — רק כשהתצוגה מתחלפת (שקיעה / עלות השחר)
      const heKey = window.HebrewDate && window.HebrewDate.key
        ? window.HebrewDate.key(simDate)
        : simDate.getFullYear() * 10000 + simDate.getMonth() * 100 + simDate.getDate();
      if (this._heKey !== heKey && window.HebrewDate) {
        this._heKey = heKey;
        window.HebrewDate(simDate).then(s => { if (s && this._heKey === heKey) $('m_date_he').textContent = s; });
      }
      // זריחת/שקיעת הירח — ליממה האזרחית של התאריך המוצג במקום הנבחר.
      // החיפוש יקר, ולכן מחושב רק כשחצות המקום (או המקום עצמו) משתנה בפועל.
      const mid = placeMidnight(this.t, this.loc);
      const rsKey = mid + '|' + this.loc.lat + ',' + this.loc.lon + ',' + this.loc.tz;
      if (this._rsKey !== rsKey) {
        this._rsKey = rsKey;
        this._rs = moonRiseSet(new Date(mid), this.loc);
      }
      $('m_rise').textContent = this._rs.rise;
      $('m_set').textContent = this._rs.set;
      // מקום הצפייה והשעה שבו לרגע המוצג — הרגע אחד, והשעון משתנה ממקום למקום.
      // ב"מותאם אישית" השעון משוער מקו האורך (זמן שמש ממוצע) — ומסומן ככזה.
      hudPlace({ name: 'm_loc', lon: 'm_lonD', lat: 'm_latD', tz: 'm_tz' }, this.loc, simDate);
      $('m_locClock').textContent = fmtAtPlace(simDate, this.loc)
        + (this.loc.tz ? '' : ' (' + T('זמן שמש ממוצע') + ')');
      // ההרכב כולו — שמש, ארץ, מסלול הירח ושני החלונות — מצויר באזור הפנוי
      // מה-HUD: במסך רחב ברצועה שמשמאלו (ב-RTL), ובמסך צר מתחתיו. בלי זה
      // לוח הנתונים, שהתארך, היה מכסה את מסלול הירח ואת הירח עצמו.
      const L = stageLayout($('moonCanvas'), W, H);
      // L.h חסום מלמטה (80): כש-HUD גבוה מן הבמה, H − top שלילי היה נותן
      // רדיוס מסלול שלילי — ושגיאת arc בפריים הראשון בטעינה בחלון צר.
      const top = L.y, LW = L.w, LX = L.x, LH = L.h;
      const earthX = LX + LW * 0.60, earthY = top + LH * 0.56, sunX = LX + LW * 0.13, sunY = earthY;
      const orbitR = Math.min(LW, LH) * 0.19;
      const ang = Math.PI - 2 * Math.PI * (this.phase / MEAN_LUN);
      const mx = earthX + Math.cos(ang) * orbitR, my = earthY + Math.sin(ang) * orbitR;
      // קרני שמש (עד אזור הארץ/הירח בלבד) + מסלול
      const rayEnd = earthX + orbitR + 26;
      ctx.strokeStyle = cv('--ill-ray'); ctx.lineWidth = 1;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(sunX + 30, sunY + k * 20); ctx.lineTo(rayEnd, sunY + k * 20); ctx.stroke(); }
      ctx.strokeStyle = cv('--ill-line'); ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(earthX, earthY, orbitR, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = cv('--ill-grid'); ctx.beginPath(); ctx.moveTo(earthX, earthY); ctx.lineTo(mx, my); ctx.stroke();
      // שמש
      const g = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 70);
      g.addColorStop(0, cv('--ill-sun-glow')); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sunX, sunY, 70, 0, 2 * Math.PI); ctx.fill();
      sprite(ctx, IMG.sun, sunX, sunY, 66, 66);
      // ארץ + ירח עם חצי מוצל
      sprite(ctx, IMG.earth, earthX, earthY, 42, 42); shade(ctx, earthX, earthY, 21, sunX, sunY);
      // ירח מצויר פשוט — יציב ברינדור (במקום תמונה זעירה שמרצדת בהקטנה)
      const mg = ctx.createRadialGradient(mx - 3, my - 3, 1, mx, my, 11);
      mg.addColorStop(0, '#f3f1ea'); mg.addColorStop(1, '#bdbbb1');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 11, 0, 2 * Math.PI); ctx.fill();
      shade(ctx, mx, my, 11, sunX, sunY);
      ctx.fillStyle = cv('--ill-text'); ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      // תווית הארץ — מתחת לכדור עם מרווח ברור (~8px). textBaseline=top מבטיח
      // שכל הטקסט יושב מתחת לנקודת העוגן (אחרת טקסט alphabetic זוחל אל הכדור).
      ctx.textBaseline = 'top';
      ctx.fillText(T('הארץ'), earthX, earthY + 29);
      // תווית הירח — מעל הירח עם מרווח מתון (~8px). textBaseline=bottom מבטיח
      // שכל הטקסט יושב מעל נקודת העוגן (ולא יזלוג מטה אל הדיסקה).
      ctx.textBaseline = 'bottom';
      ctx.fillText(T('הירח'), mx, Math.max(top + 13, my - 19));
      ctx.textBaseline = 'alphabetic';
      // תצוגת הירח כפי שנראה מהארץ — ברצועת ה-HUD, מתחתיו, כשנותר שם מקום
      // (הרצועה שמורה ממילא ואינה גוזלת מן ההרכב); ואם לאו — בפינה התחתונה
      // של האזור הפנוי, שמנגד לשמש, ברדיוס המוגבל למקום שמעבר למסלול, כדי
      // שלא יתנגש בירח המקיף ובתוויתו במסכים צרים.
      let vR, vx, vy;
      const colR = L.colW ? Math.min(Math.min(W, H) * 0.15, L.colW / 2 - 16, (H - L.hudB - 62) / 2) : 0;
      if (colR >= 40) { vR = colR; vx = L.colX + L.colW / 2; vy = H - vR - 20; }
      else {
        vR = Math.max(28, Math.min(Math.min(LW, H) * 0.15, (LX + LW - rayEnd - 28) / 2));
        vx = LX + LW - vR - 16; vy = H - vR - 20;
      }
      ctx.fillStyle = cv('--ill-muted'); ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(T('הירח מכדור הארץ'), vx, vy - vR - 12);
      // מפת השמים: צפון המלקה למעלה, מזרח לשמאל — הצד המואר פונה אל השמש,
      // והקרניים נוטות לצפון או לדרום כרוחב הירח (רמב"ם פי"ט)
      const litAng = horns ? Math.atan2(horns.n, horns.e) : undefined;
      drawPhase(ctx, vx, vy, vR, this.phase, litAng);
      ctx.fillStyle = cv('--ill-muted'); ctx.font = '9px sans-serif'; ctx.textBaseline = 'top';
      ctx.fillText(T('מזרח'), vx - vR + 4, vy + vR + 4); ctx.fillText(T('מערב'), vx + vR - 4, vy + vR + 4);
      ctx.textBaseline = 'alphabetic';
      if (litAng !== undefined) {   // סימון כיוון השמש — הצד המואר פונה אליה
        ctx.strokeStyle = cv('--ill-ray'); ctx.setLineDash([2, 3]); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(vx + Math.cos(litAng) * (vR + 3), vy + Math.sin(litAng) * (vR + 3));
        ctx.lineTo(vx + Math.cos(litAng) * (vR + 12), vy + Math.sin(litAng) * (vR + 12)); ctx.stroke(); ctx.setLineDash([]);
      }
      // חלון תצפית השמים — בפינה העליונה שמנגד ל-HUD (ימין ב-RTL ⇒ החלון משמאל)
      if (W >= 520) {
        const dR = Math.max(50, Math.min(LW * 0.12, LH * 0.16, 92));
        const rtl = getComputedStyle(document.body).direction !== 'ltr';
        const dx = rtl ? LX + 24 + dR + 14 : LX + LW - 24 - dR - 14;
        drawMoonSky(ctx, dx, top + 38 + dR, dR, pos, this.phase, this.loc.name);
      }
      // לבנה מעל האופק בשעות היום — נראית או לא, לפי מרחקה מן החמה
      const dayVis = dayVisibility(pos);
      const dayNote = { hidden: 'ביום אינה נראית לעין', hard: 'ביום נראית בקושי', visible: 'נראית גם ביום' }[dayVis];
      $('m_pos').textContent = !pos ? '—'
        : pos.moon.alt > 0 ? T(compassName(pos.moon.az)) + ' · ' + pos.moon.alt.toFixed(0) + '°'
          + (dayNote ? ' — ' + T(dayNote) : '')
        : T('מתחת לאופק');
      if (!this.hintDone) drawHint(ctx, W);
    },
    bind() {
      if (this._bound) return; this._bound = true;
      this.t = Date.now();   // ברירת מחדל: מצב הירח עכשיו
      this.day = moonAgeAt(this.t);
      this._syncDate();
      const stop = () => { this.playing = false; $('m_play').textContent = T('▶ הפעל'); };
      $('m_play').onclick = e => { this.playing = !this.playing; this.hintDone = true; e.target.textContent = this.playing ? T('⏸ השהה') : T('▶ הפעל'); };
      // קפיצה לרגעי המחזור: מולד (קיבוץ), ניגוד (מילוי), וזמני ברכת הלבנה.
      // כל הקפיצות מעוגנות לחודש המוצג (_monthT0) ואינן זולגות לחודש הבא —
      // גם בלחיצות חוזרות בכל סדר שהוא. מעבר חודש נעשה בכפתורי החודש בלבד.
      const jump = (id, target) => { const b = $(id); if (b) b.onclick = () => {
        this.t = this._monthT0() + target * 86400000;
        stop(); this._syncDate();
      }; };
      jump('m_jNew', 0);
      // ר"ה כ' ע"ב: כ"ד שעות מכוסה הלבנה סביב הקיבוץ — "לדידן" (בבל) י"ח מהן
      // לאחר המולד, ו"לדידהו" (ארץ ישראל) שש בלבד; ומכאן שני הרגעים הללו,
      // שהם הראשונים שאפשר בהם לראות את הלבנה החדשה לשתי הלשונות.
      jump('m_j6h', 0.25);
      jump('m_j18h', 0.75);
      jump('m_j3', 3);
      jump('m_j7', 7);
      // רגע הראייה — כשליש שעה (20 דקות) אחר שקיעת החמה הראשונה שאחרי
      // הקיבוץ, במקום הצפייה הנבחר: הוא "עת הראייה" שחשבון הרמב"ם (פי"ד)
      // מכוון אליה, והרגע שבו נמדד "האורך הראשון" שקובע אם תיראה הלבנה.
      // ברוחב קוטבי (אין שקיעה בטווח החיפוש) — נפילה לי"ח שעות מן המולד.
      $('m_jSee').onclick = () => {
        const t0 = this._monthT0();
        let t = null;
        try {
          const AE = window.Astronomy, obs = new AE.Observer(this.loc.lat, this.loc.lon, 0);
          const s = AE.SearchRiseSet(AE.Body.Sun, obs, -1, AE.MakeTime(new Date(t0)), 2);
          if (s) t = s.date.getTime() + 20 * 60000;
        } catch (_) {}
        this.t = t == null ? t0 + 0.75 * 86400000 : t;
        stop(); this._syncDate();
      };
      // הניגוד אינו נופל בדיוק באמצע החודש — הירח אינו נע במהירות אחידה;
      // לכן הוא נדרש כמופע אמיתי (180°) ולא כמחצית אורך החודש
      $('m_jFull').onclick = () => {
        const t0 = this._monthT0();
        const f = moonPhaseAfter(180, t0);
        this.t = f == null ? t0 + lunation(t0).len / 2 * 86400000 : f;
        stop(); this._syncDate();
      };
      // מעבר מפורש בין חודשים — אל הקיבוץ האמיתי הסמוך; היום בחודש נשמר
      // בקירוב, וכפתורי הרגעים מכוונים מעתה אל החודש החדש
      const shiftMonth = (id, dir) => { const b = $(id); if (b) b.onclick = () => {
        const cur = lunation(this.t), age = this.t - cur.t0;
        // אורכי החודשים אינם שווים; גיל שאינו נכנס בחודש היעד נקטע, שלא יזלוג
        const nt0 = dir > 0 ? cur.t1 : lunation(cur.t0 - 1000).t0;
        const nxt = lunation(nt0 + 1000);
        this.t = nt0 + Math.min(age, nxt.t1 - nt0 - 1000);
        stop(); this._syncDate();
      }; };
      shiftMonth('m_prevM', -1);
      shiftMonth('m_nextM', +1);
      $('m_today').onclick = () => { this.t = Date.now(); stop(); this._syncDate(); };
      $('m_speed').oninput = e => { this.speed = +e.target.value; $('m_spdL').textContent = this.speed.toFixed(1); };
      // גרירת "יום בחודש" — מציבה את הרגע בתוך החודש המוצג. טווח המחוון נקבע
      // באורכו האמיתי של החודש (sync), והקצה נקטע שלא יגלוש אל הקיבוץ הבא
      $('m_scrub').oninput = e => {
        const cur = lunation(this.t);
        this.t = cur.t0 + Math.min(+e.target.value * 86400000, cur.t1 - cur.t0 - 1000);
        stop(); this._syncDate();
      };
      // מקום הצפייה: בחירה מן הרשימה קובעת רוחב+אורך+אזור זמן; עריכה ידנית
      // של הקואורדינטות מעבירה ל"מותאם אישית" (ואז אזור הזמן מוערך מקו האורך).
      $('m_city').onchange = e => {
        const opt = e.target.selectedOptions[0], v = e.target.value;
        if (!v) { this.loc = { lat: this.loc.lat, lon: this.loc.lon, tz: null, name: 'מותאם אישית' }; return; }
        const [la, lo] = v.split(',').map(Number);
        $('m_lat').value = la; $('m_lon').value = lo;
        this.loc = { lat: la, lon: lo, tz: opt.dataset.tz || null, name: opt.textContent.trim() };
      };
      const mCustom = () => { $('m_city').value = ''; this.loc.tz = null; this.loc.name = 'מותאם אישית'; };
      $('m_lat').oninput = e => { this.loc.lat = Math.max(-89, Math.min(89, +e.target.value || 0)); mCustom(); };
      $('m_lon').oninput = e => { this.loc.lon = Math.max(-180, Math.min(180, +e.target.value || 0)); mCustom(); };
      $('m_go').onclick = () => {
        const y = Math.min(2240, +$('m_yy').value), m = +$('m_mm').value, d = +$('m_dd').value;
        if (!y || !m || !d) return;
        this.t = new Date(y, m - 1, d, +$('m_hh').value || 0, +$('m_mi').value || 0, 0).getTime();
        stop();
      };
    },
    _syncDate() {
      const d = new Date(this.t);
      const set = (id, v) => { const el = $(id); if (el && !window.__fieldLocked(el)) el.value = v; };
      set('m_dd', d.getDate()); set('m_mm', d.getMonth() + 1); set('m_yy', d.getFullYear());
      set('m_hh', d.getHours()); set('m_mi', d.getMinutes());
    },
    sync() {
      // טווח המחוון הוא אורכו האמיתי של החודש המוצג (29.27–29.83 ימים)
      const sc = $('m_scrub');
      sc.max = lunation(this.t).len.toFixed(2);
      if (document.activeElement !== sc) sc.value = this.day.toFixed(2);
      this._syncDate();
    },
  };
  function shade(ctx, cx, cy, r, sunX, sunY) {
    const a = Math.atan2(cy - sunY, cx - sunX);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.clip();
    ctx.fillStyle = cv('--ill-night'); ctx.beginPath(); ctx.arc(cx, cy, r + 1, a - Math.PI / 2, a + Math.PI / 2); ctx.fill(); ctx.restore();
  }
  // גוף הירח מצויר וקטורית — חד בכל קנה מידה (במקום תמונה זעירה מוגדלת ומטושטשת)
  // מראה סלעי: בסיס מוצלל, "ימות" (maria) כהים, ומכתשים עם שפה מוארת לתחושת עומק.
  function drawMoonDisc(ctx, cx, cy, R) {
    const g = ctx.createRadialGradient(cx - R * 0.32, cy - R * 0.32, R * 0.08, cx, cy, R);
    g.addColorStop(0, '#f3f1ea'); g.addColorStop(0.6, '#d3d1c7'); g.addColorStop(1, '#aeaca2');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
    // "ימות" — כתמים כהים גדולים ורכים
    ctx.fillStyle = 'rgba(118,116,106,0.30)';
    for (const [dx, dy, r] of [[-.22,-.18,.34],[.28,.10,.28],[-.05,.40,.26],[.34,-.34,.18]]) {
      ctx.beginPath(); ctx.arc(cx + dx * R, cy + dy * R, r * R, 0, 2 * Math.PI); ctx.fill();
    }
    // מכתשים — צל פנימי + שפה מוארת בצד שמאל-עליון
    for (const [dx, dy, r] of [[-.30,-.10,.13],[.22,.20,.11],[.06,-.40,.085],[-.20,.34,.10],
        [.40,-.18,.07],[.14,-.06,.055],[-.40,.12,.06],[.02,.16,.075],[.30,.40,.05],[-.12,-.34,.045]]) {
      const x = cx + dx * R, y = cy + dy * R, cr = r * R;
      ctx.fillStyle = 'rgba(94,92,84,0.34)';
      ctx.beginPath(); ctx.arc(x, y, cr, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(255,253,245,0.32)'; ctx.lineWidth = Math.max(0.6, cr * 0.18);
      ctx.beginPath(); ctx.arc(x, y, cr * 0.92, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
  }
  // litAng — זווית (במסך, רדיאנים) של מרכז הצד המואר; בלעדיה הצד המואר לימין
  // (מולד→ניגוד) או לשמאל. מסובב את הצל בלבד — פני הירח נשארים במקומם.
  function drawPhase(ctx, cx, cy, R, day, litAng) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.clip();
    // תצלום אמיתי של הירח (LRO/NASA, נחלת הכלל); נפילה לציור וקטורי עד שייטען
    if (IMG.moonReal.complete && IMG.moonReal.naturalWidth) {
      ctx.filter = 'brightness(1.5) contrast(0.9)';   // הבהרה — ירח לבן יותר
      ctx.drawImage(IMG.moonReal, cx - R, cy - R, 2 * R, 2 * R);
      ctx.filter = 'none';
    } else drawMoonDisc(ctx, cx, cy, R);
    const theta = 2 * Math.PI * (day % MEAN_LUN) / MEAN_LUN, a = R * Math.cos(theta);
    const waning = A.moonWaning(day), limb = waning ? 1 : -1, term = waning ? -1 : 1, N = 72;
    if (litAng !== undefined) {
      ctx.translate(cx, cy); ctx.rotate(litAng - (waning ? Math.PI : 0)); ctx.translate(-cx, -cy);
    }
    ctx.fillStyle = cv('--ill-night'); ctx.beginPath();
    for (let i = 0; i <= N; i++) { const u = Math.PI * i / N; ctx.lineTo(cx + limb * R * Math.sin(u), cy - R * Math.cos(u)); }
    for (let i = N; i >= 0; i--) { const u = Math.PI * i / N; ctx.lineTo(cx + term * a * Math.sin(u), cy - R * Math.cos(u)); }
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.strokeStyle = cv('--ill-line'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  }

  // ════════════════ מהלך השמש — שנת חמה ════════════════
  const BETA = 24;
  const year = {
    // hour = השעון האזרחי במקום הנבחר (כולל שעון קיץ). ההמרה לזוית השעה נעשית
    // ב-solarHour(): הפחתת היסט אזור הזמן, הוספת קו האורך המקומי ומשוואת הזמן.
    hour: 12, dayY: 0, lat: 31.78, lon: 35.24, tz: 'Asia/Jerusalem', cityName: 'ירושלים',
    speed: 2, playing: false, auto: true, viewAz: 90, viewEl: 20, upObs: false, hintDone: false, _bound: false,
    view: 'sky',              // 'sky' — כיפת הרקיע; 'tilt' — נטיית כדור הארץ (המסלול במלוא הבמה); 'wheel' — הארץ בתוך הגלגל הנטוי
    step(dt) { if (this.playing) { this.hour += this.speed * dt; if (this.hour >= 24) { this.hour -= 24; if (this.auto) this.nextDay(); } } },
    // מעבר ליום הבא; בסוף שנת החמה ממשיכים אל המחזור הבא (שמתחיל ברגע שזה
    // מסתיים), ובגבול YEAR_MAX — חזרה לראש אותו מחזור
    nextDay() {
      const s = yearSpan();
      if (this.dayY + 1 < s.days) { this.dayY += 1; return; }
      if (s.y < YEAR_MAX) { setAnchor(s.y + 1, _autoSpan); this.dayY = this.dayY + 1 - s.days; }
      else this.dayY = (this.dayY + 1) % s.days;
    },
    // שנת העוגן שלחצני התקופות פועלים בה. כשקפיצה לתקופה הוליכה אל המחזור
    // הסמוך (תקופה לפי החשבון שקדמה לשוויון או איחרה אחרי הבא) — נשארים
    // בשנה שממנה קפצו, שלא ידלגו הלחצנים הבאים לשנה אחרת.
    tekYear() {
      const r = this._tekRef, y = yearSpan().y;
      return r && r.spanY === y ? r.y : y;
    },
    // שורת ההסבר שתחת לחצני שמואל ורב אדא: הרגע בזמן ירושלים האמצעי,
    // ומרחקו מן התקופה האמיתית של אותה שנה
    _tekNote(method, i, t, y) {
      const el = $('y_tekNote'); if (!el) return;
      const d = new Date(t + window.HebCal.JLM_MEAN_MS);
      const pad = n => String(n).padStart(2, '0');
      const date = window.I18N && window.I18N.active
        ? T(GREG_MONTHS[d.getUTCMonth()]) + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear()
        : d.getUTCDate() + ' ב' + GREG_MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
      let txt = T('תקופת') + ' ' + T(['ניסן', 'תמוז', 'תשרי', 'טבת'][i]) + ' ' +
        T(method === 'ada' ? 'לרב אדא' : 'לשמואל') + ': ' + date + ', ' +
        pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' (' + T('זמן ירושלים האמצעי') + ')';
      const m = tekufaMoment(i, y);
      if (m) {
        const diff = (t - m.getTime()) / 3600000, a = Math.abs(diff);
        const days = Math.floor(a / 24), hrs = Math.round(a - days * 24);
        txt += ' — ' + days + ' ' + T('ימים') + ' ' + T('ו-') + hrs + ' ' + T('שעות') + ' ' +
          T(diff >= 0 ? 'אחרי התקופה האמיתית' : 'לפני התקופה האמיתית');
      }
      el.textContent = txt;
    },
    // קפיצה אל רגע נתון (UTC ms) — בתאריך ובשעון האזרחיים של המקום הנבחר
    goInstant(t, auto) {
      const o = tzOffsetHours(this.tz, new Date(t)), off = o === null ? Math.round(this.lon / 15) : o;
      const r = placeInstant(t, off, auto);
      this.dayY = r.dayY; this.hour = r.hour;
    },
    // היסט אזור הזמן בשעות; ללא אזור זמן ידוע — הערכה לפי קו האורך
    tzOff() {
      const o = tzOffsetHours(this.tz, dayYToDate(this.dayY));
      return o === null ? Math.round(this.lon / 15) : o;
    },
    eot() { return equationOfTime(dayYToDate(this.dayY)); },
    // שעון אזרחי → שעה שמשית אמיתית (חצות היום האמיתי = 12:00) — נפילה סכמטית
    solarHour(h) {
      return (h === undefined ? this.hour : h) - this.tzOff() + this.lon / 15 + this.eot();
    },
    // שעה שמשית אמיתית → שעון אזרחי — נפילה סכמטית
    civilHour(s) { return s + this.tzOff() - this.lon / 15 - this.eot(); },
    // הרגע המוצג: התאריך שבאיור + השעון האזרחי במקום הנבחר
    instant() {
      const d = dayYToDate(this.dayY);
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
        + (this.hour - this.tzOff()) * 3600000);
    },
    // מיקום השמש האמיתי לרגע המוצג (Astronomy Engine): זוית השעה המקומית
    // והנטייה. האיור וה-HUD נצמדים לזמנים האמיתיים; אם המנוע אינו זמין —
    // נפילה למודל הסכמטי (שנת שמואל + משוואת הזמן).
    sun() {
      try {
        const AE = window.Astronomy, t = AE.MakeTime(this.instant());
        const eq = AE.Equator(AE.Body.Sun, t, new AE.Observer(this.lat, this.lon, 0), true, true);
        const H = (((AE.SiderealTime(t) * 15 + this.lon - eq.ra * 15) % 360) + 360) % 360;
        return { H, dec: eq.dec };
      } catch (e) {
        return { H: (((this.solarHour() - 12) * 15 % 360) + 360) % 360, dec: A.solarDecl(this.dayY) };
      }
    },
    // זריחה/שקיעה/חצות אמיתיים ליום המוצג — במטמון (חיפושי AE יקרים יחסית)
    riseSet() {
      const key = yearSpan().y + '|' + Math.floor(this.dayY) + '|' + this.lat + '|' + this.lon + '|' + this.tz;
      if (this._rsKey === key) return this._rs;
      this._rsKey = key;
      let out = null;
      try {
        const AE = window.Astronomy, obs = new AE.Observer(this.lat, this.lon, 0);
        const d = dayYToDate(this.dayY);
        const t0 = AE.MakeTime(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
          - this.tzOff() * 3600000));
        const rise = AE.SearchRiseSet(AE.Body.Sun, obs, +1, t0, 1.2);
        const set  = AE.SearchRiseSet(AE.Body.Sun, obs, -1, t0, 1.2);
        const noon = AE.SearchHourAngle(AE.Body.Sun, obs, 0, t0);
        const mid  = AE.SearchHourAngle(AE.Body.Sun, obs, 12, t0);
        // הלילה שאחרי היום הזה — מן השקיעה עד הזריחה הבאה; והיממה משקיעה
        // לשקיעה (אינה 24 שעות בדיוק — התאריך הבא מוצג בשניות)
        let rise2 = null, set2 = null;
        if (set) {
          const after = set.AddDays(0.002);
          rise2 = AE.SearchRiseSet(AE.Body.Sun, obs, +1, after, 1.2);
          set2  = AE.SearchRiseSet(AE.Body.Sun, obs, -1, after, 1.2);
        }
        out = {
          rise: rise && rise.date, set: set && set.date,
          rise2: rise2 && rise2.date, set2: set2 && set2.date,
          noon: noon && noon.time.date, mid: mid && mid.time.date,
          midAlt: mid && mid.hor ? mid.hor.altitude : null,
        };
      } catch (e) {}
      return (this._rs = out);
    },
    // רגע מוחלט → השעון האזרחי במקום הנבחר
    civilOfDate(dt) { return (((dt.getTime() / 3600000 + this.tzOff()) % 24) + 24) % 24; },
    proj(v, cx, cy, R) {
      const a = this.viewAz * Math.PI / 180, b = BETA * Math.PI / 180;
      const E = v.E * Math.cos(a) - v.N * Math.sin(a), N = v.E * Math.sin(a) + v.N * Math.cos(a);
      return { x: cx - R * E, y: cy - R * (v.U * Math.cos(b) - N * Math.sin(b)) };
    },
    circle(ctx, dec, cx, cy, R, upCol, w, occ) {
      let prev = null;
      for (let H = 0; H <= 360.001; H += 3) {
        const v = A.sunHorizon(H, dec, this.lat), p = this.proj(v, cx, cy, R), oc = occ ? occ(v, p) : false;
        if (prev && !(prev.oc && oc)) {       // דלג על קטע שכולו מאחורי כדור הארץ (מוסתר)
          const above = prev.U > 0 && v.U > 0;
          ctx.strokeStyle = above ? upCol : withA(upCol, 0.22); ctx.lineWidth = w;
          ctx.setLineDash(above ? [] : [4, 5]); ctx.beginPath(); ctx.moveTo(prev.p.x, prev.p.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
        prev = { p, U: v.U, oc };
      }
      ctx.setLineDash([]);
    },
    // אורך המלקה האמיתי של השמש לרגע המוצג (מעלות, 0° = ראש טלה) — לחלונית
    // הגלגל; בלי המנוע — סכמטי מן היום מתקופת ניסן
    sunLon() {
      try { const AE = window.Astronomy; return AE.SunPosition(AE.MakeTime(this.instant())).elon; }
      catch (e) { return ((360 * this.dayY / A.SOLAR_YEAR) % 360 + 360) % 360; }
    },
    draw() {
      if (this.view === 'tilt') return this.drawTilt();
      if (this.view === 'wheel') return this.drawWheel();
      const { ctx, W, H } = fit($('yearCanvas'));
      ctx.clearRect(0, 0, W, H);
      // cy מוסט מעט מטה ו-R מוקטן כדי לפנות מקום לשורת ההסבר בראש (פסגת המסלול במרכז-עליון).
      // במסכים צרים מורידים את מרכז המסלול מתחת ל-HUD כדי שלא יכסה את האיור.
      let cx = W / 2, cy, R;
      if (W >= 760) {
        // רצועה שמורה ל-HUD מימין, כדי שהכיפה לא תצויר מתחתיו
        const L = stageLayout($('yearCanvas'), W, H);
        cx = L.x + L.w / 2; cy = H / 2 + 12; R = Math.min(L.w * 0.40, (H - 54) / 2);
      }
      else {
        if (_layout.yearTop === null) _layout.yearTop = hudInset($('yearCanvas'), W, 54);
        const usableH = H - _layout.yearTop - 10;
        cy = _layout.yearTop + usableH / 2; R = Math.min(W * 0.40, usableH / 2);
      }
      const yR = R * Math.sin(BETA * Math.PI / 180);
      // מיקום השמש האמיתי (Astronomy Engine) — המסלול הנוכחי והשמש עצמה
      const sn = this.sun(), dec = sn.dec;
      ctx.strokeStyle = cv('--ill-horizon'); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, R, yR, 0, 0, 2 * Math.PI); ctx.stroke();
      ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const [az, lbl] of [[180, 'דרום'], [0, 'צפון'], [90, 'מזרח'], [270, 'מערב']]) {
        const rd = az * Math.PI / 180, p = this.proj({ E: 1.15 * Math.sin(rd), N: 1.15 * Math.cos(rd), U: 0 }, cx, cy, R);
        ctx.fillText(T(lbl), p.x, p.y);
      }
      // ציר העולם
      const pole = this.proj({ E: 0, N: Math.cos(this.lat * Math.PI / 180), U: Math.sin(this.lat * Math.PI / 180) }, cx, cy, R);
      ctx.strokeStyle = cv('--ill-grid'); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(pole.x, pole.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = cv('--ill-muted'); ctx.font = '11px sans-serif'; ctx.fillText(T('ציר העולם'), pole.x, pole.y - 10);
      // השמש (כיוון) + כדור הארץ. מציירים את הכדור תחילה, ואז את מסלולי השמיים והשמש מעליו עם
      // הסתרה (occlusion): מה שמאחורי הכדור (בצד הרחוק מהצופה) מוסתר על־ידו, ומה שלפניו מצויר מעליו.
      const s = this.season();
      const v = A.sunHorizon(sn.H, dec, this.lat), p = this.proj(v, cx, cy, R), up = v.U > 0, sR = up ? 17 : 13;
      const gR = Math.max(26, R * 0.2);
      const va = this.viewAz * Math.PI / 180, vb = BETA * Math.PI / 180;
      const ev = [Math.sin(va) * Math.cos(vb), Math.cos(va) * Math.cos(vb), Math.sin(vb)];   // כיוון הצופה (עומק)
      // נקודה מוסתרת אם היא נופלת בתוך דיסקת הכדור וגם בצדו הרחוק (רכיב עומק שלילי)
      const occ = (vd, pt) => { const dx = pt.x - cx, dy = pt.y - cy; return dx*dx + dy*dy < gR*gR && (vd.E*ev[0] + vd.N*ev[1] + vd.U*ev[2]) < 0; };
      drawGlobe(ctx, cx, cy, gR, v, this.viewAz, this.lat, this.lon);
      // מסלולי ייחוס + תוויות. מדרום לקו המשוה הקיץ והחורף מתהפכים:
      // המסלול הגבוה שם (נטייה דרומית, תקופת טבת) הוא הקיץ. סמוך לקו המשוה
      // (3°±) אין לא קיץ ולא חורף — הקווים מסומנים כקווי ההיפוך בלבד.
      const south = this.lat < 0, nearEq = Math.abs(this.lat) <= 3;
      this.circle(ctx, 23.44, cx, cy, R, cv(south ? '--ill-winter' : '--ill-summer'), 1.2, occ);
      this.circle(ctx, 0, cx, cy, R, cv('--ill-text'), 1.2, occ);
      this.circle(ctx, -23.44, cx, cy, R, cv(south ? '--ill-summer' : '--ill-winter'), 1.2, occ);
      for (const [dc, lbl, col] of [
          [23.44, nearEq ? 'קו ההיפוך הצפוני' : (south ? 'חורף' : 'קיץ'), cv(south ? '--ill-winter' : '--ill-summer')],
          [0, 'שוויון', cv('--ill-text')],
          [-23.44, nearEq ? 'קו ההיפוך הדרומי' : (south ? 'קיץ' : 'חורף'), cv(south ? '--ill-summer' : '--ill-winter')]]) {
        const tp = this.proj(A.sunHorizon(0, dc, this.lat), cx, cy, R);
        ctx.fillStyle = col; ctx.font = '11px sans-serif'; ctx.fillText(T(lbl), tp.x + 24, tp.y - 2);
      }
      // המסלול הנוכחי
      this.circle(ctx, dec, cx, cy, R, cv(s.c), 2.6, occ);
      // השמש — מצוירת מעל הכדור כשהיא לפניו, ומוסתרת רק כשהיא ממש מאחוריו
      if (!occ(v, p)) {
        if (up) { const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, sR * 2.4); g.addColorStop(0, cv('--ill-sun-glow')); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, sR * 2.4, 0, 2 * Math.PI); ctx.fill(); }
        ctx.globalAlpha = up ? 1 : 0.5; sprite(ctx, IMG.sun, p.x, p.y, 2 * sR, 2 * sR); ctx.globalAlpha = 1;
      }
      if (!this.hintDone) drawHint(ctx, W, 'גררו לסיבוב · ▶ הפעל להנעה');
      this.hud(v.U, sn);
    },
    // ── חלונית "הגלגל הנטוי" — הארץ בתוך כדור השמים, כתמונת חז״ל והרמב״ם ──
    // מבט מבחוץ: הארץ עומדת במרכז, וכדור השמים סובב סביבה על ציר הקטבים
    // ממזרח למערב פעם ביממה — ועמו נישאים השמש והמזלות. גלגל המזלות נטוי
    // 23.44° למשווה השמים (חציו צפונה וחציו דרומה), והשמש נודדת בו ממזל למזל
    // במשך השנה. אותה מציאות שבכיפת הרקיע ובאיור המסלול — משתי זוויות.
    //
    // מערכת הצירים צמודה לארץ (שאינה סובבת בתמונה זו): i — כיוון קו האורך של
    // הצופה במישור המשווה, j = k×i (מזרחה), k — ציר הקטבים. נקודה ברקיע
    // בזוית שעה H ובנטייה δ: P = cosδ(cosH·i − sinH·j) + sinδ·k — כך הסיבוב
    // היומי (H גדל) מוליך את השמים ממזרח (j) דרך המרידיאן (i) אל המערב (−j),
    // בדיוק כמו בכיפה: השמש עולה במזרח הצופה. זוית השעה והנטייה של השמש הן
    // אלו שב-sun() — אותם ערכים שבלוח הנתונים; גלגל המזלות ממוקם לפי זמן
    // הכוכבים המקומי הנגזר מהן ומאורך המלקה של השמש, ולכן השמש עומדת בדיוק
    // על אמצע הרצועה, במזלה.
    drawWheel() {
      const c = $('yearCanvas'), { ctx, W, H } = fit(c);
      ctx.clearRect(0, 0, W, H);
      let X = 0, Y = 0, AW = W, AH = H;
      if (W >= 760) { const L = stageLayout(c, W, H); X = L.x; Y = L.y; AW = L.w; AH = L.h; }
      else {
        if (_layout.yearTop === null) _layout.yearTop = hudInset(c, W, 54);
        Y = _layout.yearTop; AH = Math.max(160, H - _layout.yearTop - 6);
      }
      const RAD = Math.PI / 180, PI = Math.PI;
      const sn = this.sun(), v = A.sunHorizon(sn.H, sn.dec, this.lat);
      const cx = X + AW / 2, cy = Y + AH / 2 + 6;
      const R = Math.max(80, Math.min(AW * 0.40, AH * 0.40 - 22));   // כדור השמים
      const er = Math.max(18, R * 0.2);                               // כדור הארץ
      const dot3 = (u, w) => u[0]*w[0] + u[1]*w[1] + u[2]*w[2];
      const cross3 = (u, w) => [u[1]*w[2] - u[2]*w[1], u[2]*w[0] - u[0]*w[2], u[0]*w[1] - u[1]*w[0]];
      // מסגרת המבט: נקודת המבט מוגבהת viewEl מעל מישור המשווה (בברירת מחדל
      // 20° — הציר כמעט מאונך על המסך), ומסתובבת סביב הציר בגרירה לצדדים
      // (viewAz; 90 = המרידיאן מלפנים). הסימן הפוך מ-(viewAz − 90) כדי שגרירה
      // ימינה תסיע את פני הכדור ימינה, כבכיפת הרקיע. גרירה מעלה ומטה מטה את
      // הציר (viewEl, כל זוית — גם מעבר לקוטב).
      //
      // upObs — "זנית הצופה למעלה": במקום שציר הקטבים יעמוד זקוף על המסך,
      // מגולגל המבט סביב קו הראייה כך שהזנית של הצופה (O) פונה למעלה — ואז
      // אופקו מאוזן וציר הקטבים נטוי על המסך כגובה הקוטב שברקיע, שהוא קו
      // הרוחב: בקו המשווה הציר מאוזן ממש (הקטבים באופק), בירושלים נטוי כ-32°,
      // ובקוטב זקוף. זו התמונה שרואה העין, והיא שמעמידה את השמש מעל הארץ.
      const ELEV = this.viewEl, ps = (90 - this.viewAz) * RAD, ce = Math.cos(ELEV * RAD), se = Math.sin(ELEV * RAD);
      const EV  = [ce * Math.cos(ps), ce * Math.sin(ps), se];
      let EUP = [-se * Math.cos(ps), -se * Math.sin(ps), ce];
      let EX  = [-Math.sin(ps), Math.cos(ps), 0];                    // EX = EUP × EV
      const la = this.lat * RAD, O = [Math.cos(la), 0, Math.sin(la)];  // הצופה (ומעליו הזנית)
      if (this.upObs) {
        // רכיב הזנית הניצב לקו הראייה הוא ה"מעלה" שבמסך; כשהזנית עומד ממש על
        // קו הראייה (מבט מן הזנית עצמו) אין לגלגול משמעות ונשארת ברירת המחדל
        const d = dot3(O, EV), u = [O[0] - d * EV[0], O[1] - d * EV[1], O[2] - d * EV[2]];
        const m = Math.hypot(u[0], u[1], u[2]);
        if (m > 1e-6) { EUP = [u[0] / m, u[1] / m, u[2] / m]; EX = cross3(EUP, EV); }
      }
      const scr = (P, r) => ({ x: cx + r * dot3(P, EX), y: cy - r * dot3(P, EUP) });
      // נקודה ברקיע: זוית שעה ונטייה (מעלות) → וקטור במערכת הארץ
      const sky = (Hd, dd) => { const h = Hd * RAD, d = dd * RAD, cd = Math.cos(d);
        return [cd * Math.cos(h), -cd * Math.sin(h), Math.sin(d)]; };
      // גלגל המזלות: אורך ורוחב מלקה → משווני (נטיית המלקה ε) → זוית שעה
      const eps = 23.44 * RAD, CE = Math.cos(eps), SE = Math.sin(eps);
      const lamS = this.sunLon();
      const raOf = (lam, bet) => { const cl = Math.cos(lam * RAD), sl = Math.sin(lam * RAD), cb = Math.cos(bet * RAD), sb = Math.sin(bet * RAD);
        const x = cb * cl, y = cb * sl * CE - sb * SE, z = cb * sl * SE + sb * CE;
        return { ra: Math.atan2(y, x) / RAD, dec: Math.asin(Math.max(-1, Math.min(1, z))) / RAD }; };
      const lst = sn.H + raOf(lamS, 0).ra;            // זמן הכוכבים המקומי — השמש על אמצע הרצועה בדיוק
      const ecl = (lam, bet) => { const q = raOf(lam, bet); return sky(lst - q.ra, q.dec); };
      const sunP = sky(sn.H, sn.dec), sunQ = scr(sunP, R), sunFront = dot3(sunP, EV) >= 0;
      const light = document.body.classList.contains('ill-light');
      const lineBase = light ? 'rgba(40,40,40,' : 'rgba(255,255,255,';
      // מעגל ברקיע: מרכזו בכיוון ax (וקטור יחידה) וזוית ראש ang — נחתך לחצי
      // הקדמי והאחורי (front=true/false) ומצויר בקטעים
      const circle = (ax, angDeg, front, style, lw, dash) => {
        const w1 = (() => { const t = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; const q = cross3(ax, t); const m = Math.hypot(q[0], q[1], q[2]); return [q[0]/m, q[1]/m, q[2]/m]; })();
        const w2 = cross3(ax, w1), ca = Math.cos(angDeg * RAD), sa = Math.sin(angDeg * RAD);
        ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.setLineDash(dash || []);
        ctx.beginPath(); let pen = false;
        for (let i = 0; i <= 120; i++) {
          const t = 2 * PI * i / 120, ct = Math.cos(t), st = Math.sin(t);
          const P = [ax[0]*ca + sa*(w1[0]*ct + w2[0]*st), ax[1]*ca + sa*(w1[1]*ct + w2[1]*st), ax[2]*ca + sa*(w1[2]*ct + w2[2]*st)];
          const q = scr(P, R), ok = (dot3(P, EV) >= 0) === front;
          if (ok) { if (pen) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); pen = true; } else pen = false;
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      const K = [0, 0, 1], south = this.lat < 0;
      const colN = cv(south ? '--ill-winter' : '--ill-summer'), colS = cv(south ? '--ill-summer' : '--ill-winter');
      // ── הרצועה: 12 מזלות ב-5 מקטעים כל אחד, ±9° רוחב (כמבט הצופה בגלגל המזלות) ──
      const HALF = 9, ELEM_V = ['rgba(200,70,30,', 'rgba(60,160,60,', 'rgba(50,130,210,', 'rgba(30,180,190,'];
      const sunSign = Math.floor((((lamS % 360) + 360) % 360) / 30);
      const belt = front => {
        for (let i = 0; i < 12; i++) {
          const base = ELEM_V[i % 4];
          for (let s = 0; s < 5; s++) {
            const l0 = i * 30 + s * 6, l1 = l0 + 6;
            const q = [ecl(l0, -HALF), ecl(l0, HALF), ecl(l1, HALF), ecl(l1, -HALF)];
            const dep = dot3(q[0], EV) + dot3(q[2], EV);
            if ((dep >= 0) !== front) continue;
            const col = base + (front ? (i === sunSign ? '0.60)' : '0.32)') : (i === sunSign ? '0.16)' : '0.08)'));
            ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1;
            const pp = q.map(P => scr(P, R));
            ctx.beginPath(); ctx.moveTo(pp[0].x, pp[0].y);
            for (let k = 1; k < 4; k++) ctx.lineTo(pp[k].x, pp[k].y);
            ctx.closePath(); ctx.fill(); ctx.stroke();
          }
          const g0 = ecl(i * 30, -HALF), g1 = ecl(i * 30, HALF);
          if ((dot3(g0, EV) + dot3(g1, EV) >= 0) !== front) continue;
          const p0 = scr(g0, R), p1 = scr(g1, R);
          ctx.strokeStyle = lineBase + (front ? '0.45)' : '0.12)'); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        // המלקה עצמה — מסלול השמש באמצע הרצועה (המעגל שמרכזו קוטב המלקה)
        circle(ecl(90, 90), 90, front, 'rgba(255,200,80,' + (front ? '0.6)' : '0.16)'), 1.2);
      };
      const fsS = Math.max(9, Math.min(12, R * 0.05));
      const signNames = front => {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 12; i++) {
          const P = ecl(i * 30 + 15, 0); if ((dot3(P, EV) >= 0) !== front) continue;
          const q = scr(P, R);
          ctx.globalAlpha = front ? 1 : 0.3;
          ctx.font = (i === sunSign ? 'bold ' : '') + fsS + 'px sans-serif'; ctx.fillStyle = cv('--ill-text');
          signLabel(ctx, T(SIGNS[i]), q.x, q.y, fsS);
          ctx.globalAlpha = 1;
        }
      };
      // ── האופק והזנית של הצופה (O — למעלה במסגרת המבט) ──
      // ארבע רוחות האופק על כדור השמים: מזרח ומערב על משווה השמים (זוית שעה
      // ∓90°), דרום וצפון על המרידיאן — בנטייה φ−90 ו-90−φ
      const horizonPts = [[270, 0, 'מזרח'], [90, 0, 'מערב'], [0, this.lat - 90, 'דרום'], [180, 90 - this.lat, 'צפון']];
      const rings = front => {
        circle(K, 90, front, lineBase + (front ? '0.5)' : '0.16)'), front ? 1.4 : 1, [3, 5]);       // משווה השמים
        circle(K, 90 - 23.44, front, withA(colN, front ? 0.7 : 0.2), 1);                            // חוג השמש בתקופת תמוז
        circle(K, 90 + 23.44, front, withA(colS, front ? 0.7 : 0.2), 1);                            // חוג השמש בתקופת טבת
        circle(O, 90, front, cv('--ill-horizon'), front ? 1.3 : 0.8, [5, 4]);                       // אופק הצופה
        belt(front); signNames(front);
        ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const [Hd, dd, lbl] of horizonPts) {
          const P = sky(Hd, dd); if ((dot3(P, EV) >= 0) !== front) continue;
          const q = scr(P, R * 1.09);
          ctx.fillStyle = withA(cv('--ill-text'), front ? 1 : 0.35); ctx.fillText(T(lbl), q.x, q.y);
        }
        // השמש — על הרצועה; מאחור עמומה (והארץ מכסה אותה כשהיא מנגד ממש)
        if (sunFront === front) {
          const sR = Math.max(9, R * 0.045);
          ctx.globalAlpha = front ? 1 : 0.4;
          if (front) { const g = ctx.createRadialGradient(sunQ.x, sunQ.y, 2, sunQ.x, sunQ.y, sR * 2.4); g.addColorStop(0, cv('--ill-sun-glow')); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sunQ.x, sunQ.y, sR * 2.4, 0, 2 * PI); ctx.fill(); }
          sprite(ctx, IMG.sun, sunQ.x, sunQ.y, 2 * sR, 2 * sR);
          ctx.globalAlpha = 1;
        }
      };
      // סדר הציור: החצי האחורי של הרקיע, הציר מאחור, הארץ, הציר מלפנים, החצי הקדמי
      rings(false);
      const pn = scr(K, R * 1.06), psn = scr([0, 0, -1], R * 1.06);
      const axisCol = cv('--ill-text');
      ctx.strokeStyle = withA(axisCol, 0.35); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(pn.x, pn.y); ctx.lineTo(psn.x, psn.y); ctx.stroke(); ctx.setLineDash([]);
      // הארץ — ביבשותיה, קו האורך של הצופה פונה ל-i (lonOff = קו האורך שלו),
      // מוארת מכיוון השמש; קווי ההיפוך והמשווה ברשת, וקו הרוחב של הצופה מודגש
      renderGlobe(ctx, cx, cy, er, [EX, EUP, EV], [[1, 0, 0], [0, 1, 0], K], sunP, this.lon * RAD,
        { lats: [-23.44, 0, 23.44], emphLat: la });
      // הציר דרך הארץ ועד קוטבי השמים
      { const qn = scr(K, er), qs = scr([0, 0, -1], er);
        ctx.strokeStyle = axisCol; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(pn.x, pn.y); ctx.lineTo(qn.x, qn.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(psn.x, psn.y); ctx.lineTo(qs.x, qs.y); ctx.stroke(); }
      // הצופה (נקודה אדומה) והזנית שמעליו — הקו מן הצופה אל הרקיע
      { const qo = scr(O, er), qz = scr(O, R), oFront = dot3(O, EV) >= 0;
        ctx.strokeStyle = oFront ? 'rgba(255,110,90,0.8)' : 'rgba(255,110,90,0.25)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(qo.x, qo.y); ctx.lineTo(qz.x, qz.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(qo.x, qo.y, 4, 0, 2 * PI);
        if (oFront) { ctx.fillStyle = '#ff5a4d'; ctx.fill(); } else { ctx.strokeStyle = 'rgba(255,90,77,0.85)'; ctx.lineWidth = 1.1; ctx.stroke(); }
        ctx.fillStyle = withA(cv('--ill-muted'), oFront ? 1 : 0.4); ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText(T('זניט'), qz.x, qz.y - 5); }
      rings(true);
      // חץ כיוון הסיבוב היומי — על משווה השמים, בנקודה הקדמית: ממזרח למערב
      { const P0 = sky(0, 0), P1 = sky(6, 0), q0 = scr(P0, R), q1 = scr(P1, R);
        const dx = q1.x - q0.x, dy = q1.y - q0.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m;
        ctx.fillStyle = withA(cv('--ill-text'), 0.8);
        ctx.beginPath(); ctx.moveTo(q0.x + ux * 9, q0.y + uy * 9);
        ctx.lineTo(q0.x - uy * 5, q0.y + ux * 5); ctx.lineTo(q0.x + uy * 5, q0.y - ux * 5); ctx.closePath(); ctx.fill(); }
      // שמות: הקטבים, משווה השמים
      ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom'; ctx.fillText(T('קוטב צפוני'), pn.x, pn.y - 4);
      ctx.textBaseline = 'top'; ctx.fillText(T('קוטב דרומי'), psn.x, psn.y + 4);
      { const q = scr(sky(0, 0), R); ctx.fillStyle = lineBase + '0.6)'; ctx.font = '10px sans-serif'; ctx.textBaseline = 'top';
        ctx.fillText(T('משווה השמים'), q.x, q.y + 9); }
      // השורה החיה בראש: מזל השמש ומעלתה בו; ומקרא בתחתית
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 13px sans-serif';
      ctx.fillText(T('השמש במזל') + ' ' + T(SIGNS[sunSign]) + ' ' + Math.floor((((lamS % 360) + 360) % 360) % 30) + '°', cx, Y + 10);
      ctx.textBaseline = 'bottom'; ctx.fillStyle = cv('--ill-muted'); ctx.font = '11px sans-serif';
      ctx.fillText(T('כדור השמים סב סביב ציר הקטבים ממזרח למערב פעם ביממה · הנקודה האדומה — הצופה, והקו המקווקו — אופקו · גררו לסיבוב המבט ולהטיית הציר'), cx, Y + AH - 8);
      this.hud(v.U, sn);
    },
    // ── חלונית "נטיית כדור הארץ" — איור המסלול במלוא הבמה ──────────────
    // הכדור מרונדר ביבשותיו וסיבובו היומי ניכר. ה-HUD ולוח הצד משותפים
    // לשלוש החלוניות.
    drawTilt() {
      const c = $('yearCanvas'), { ctx, W, H } = fit(c);
      ctx.clearRect(0, 0, W, H);
      let area;
      if (W >= 760) { const L = stageLayout(c, W, H); area = { x: L.x, y: L.y, w: L.w, h: L.h }; }
      else {
        if (_layout.yearTop === null) _layout.yearTop = hudInset(c, W, 54);
        area = { x: 0, y: _layout.yearTop, w: W, h: Math.max(160, H - _layout.yearTop - 6) };
      }
      const sn = this.sun(), v = A.sunHorizon(sn.H, sn.dec, this.lat);
      this.drawSeasons(sn.dec, sn.H, Object.assign({ ctx }, area));
      this.hud(v.U, sn);
    },
    // ── מדוע מסלול השמש נודד? — איור עזר בפאנל ─────────────────────────
    // מבט אלכסוני על מסלול הארץ סביב השמש, מצפון למישור המסלול (מישור המלקה):
    // המסלול נראה כאליפסה. ציר הסיבוב נטוי 23.44° וכיוונו קבוע בחלל, ולכן
    // בתקופת תמוז החצי הצפוני רכון אל השמש ובטבת ממנה והלאה.
    //
    // ההיטל מחושב בשלושה ממדים ממש: EX ימינה במסך, EUP מעלה, ו-EV לעומק (אל
    // הצופה). זה תיקון עיקרי: קודם צוירו קו המשווה וגבול היום־לילה כקווים
    // *ניצבים על המסך* לציר שעל המסך — ומכיוון שההיטל אלכסוני יצא שהקרן מן
    // השמש פגעה בקו המשווה בימים 43 ו-226 מתקופת ניסן במקום בתקופות ניסן
    // ותשרי עצמן, וגבול היום־לילה לא התאים לכיוון השמש. כאן קו המשווה, גבול
    // היום־לילה והנקודה שהשמש מעליה כולם היטלים של מעגלים בחלל — ולכן הם
    // מתאימים לכיוון השמש בכל נקודה שבמסלול.
    // area — אזור הציור {ctx,x,y,w,h} בבמה (חלונית "נטיית כדור הארץ"); הכדור
    // מרונדר ביבשותיו (renderGlobe) ולא כסמליל, כדי שייראה סיבובו.
    // (עד 1.2.7 צויר האיור גם כחלונית קטנה בפינת כיפת הרקיע; הוסרה משנתייחדה
    // לו חלונית משלו.)
    drawSeasons(dec, hourAng, area) {
      const { ctx, x: X, y: Y, w: W, h: H } = area;
      const cx = X + W / 2, cy = Y + H / 2 + 2;
      // המסלול גדל עד שהכדור (0.21a), שמות התקופות (מעבר לכדור) והשורות
      // שבראש ובתחתית נכנסים — לגובה: 2·(0.44a+0.21a+16+2.4fs)+2·24 ≤ H
      const a = Math.max(90, Math.min((W - 40) / 2.5, (H - 150) / 1.3)), b = a * 0.44;
      const fs = Math.max(11, Math.min(15, a / 22));   // גופן השמות
      const er = a * 0.21, sunR = a * 0.2;   // הכדור והשמש — סכמטיים (הכדור מוגדל שייראו יבשותיו)
      // בסיס ההיטל. גובה נקודת המבט מעל מישור המסלול נגזר מיחס האליפסה עצמו
      // (b/a = sin α), ולכן המסלול והכדור מצוירים באותו היטל בדיוק.
      const sinA = b / a, cosA = Math.sqrt(1 - sinA * sinA);
      const EX = [1, 0, 0], EUP = [0, sinA, cosA], EV = [0, -cosA, sinA];
      const dot3 = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      const cross3 = (u, v) => [u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0]];
      const norm3 = u => { const m = Math.hypot(u[0], u[1], u[2]) || 1; return [u[0]/m, u[1]/m, u[2]/m]; };
      // מסלול הארץ (סכמטי)
      ctx.strokeStyle = cv('--ill-line'); ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.ellipse(cx, cy, a, b, 0, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      // מיקום על המסלול: תקופת תמוז מימין (שם הציר הקבוע רכון אל השמש), טבת
      // משמאל, ותקופות השוויון בקצות האליפסה. הארץ נעה נגד כיוון השעון — כמות
      // שהיא נראית ממש מצפון למישור המסלול. הזוית נגזרת מאורך המלקה האמיתי
      // של השמש (Astronomy Engine): ארבע התקופות רחוקות זו מזו 90° באורך
      // המלקה בשווה אף שאינן שוות בזמן, וכך רוחב הנקודה הצהובה שעל הכדור
      // (sin ε · sin λ) שווה בדיוק לנטייה האמיתית שבשורת הנתונים. בלי המנוע —
      // נפילה לתנועה סכמטית אחידה ברבעים שווים.
      const lam = d => {
        try {
          const AE = window.Astronomy;
          return (AE.SunPosition(AE.MakeTime(dayYToDate(d))).elon - 90) * Math.PI / 180;
        } catch (e) { return 2 * Math.PI * (d - 91.31) / A.SOLAR_YEAR; }
      };
      const orbit = d => { const l = lam(d); return [Math.cos(l), Math.sin(l), 0]; };
      const scr = P => ({ x: cx + a * dot3(P, EX), y: cy - a * dot3(P, EUP) });
      // השמש במרכז
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, sunR);
      g.addColorStop(0, cv('--ill-sun-glow')); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, sunR, 0, 2 * Math.PI); ctx.fill();
      sprite(ctx, IMG.sun, cx, cy, sunR, sunR);
      // ארבע התקופות על המסלול — ברגעיהן האמיתיים (רבעים סכמטיים בלי המנוע).
      // הנקודות כאן, והשמות בסוף הציור (אחרי הכדור), שהכדור לא יכסה את שם
      // התקופה שהוא עומד בה
      const spn = yearSpan(), tkd = spn.tek || [0, 91.31, 182.62, 273.94];
      const TEKUFOT = [[tkd[0], 'ניסן'], [tkd[1], 'תמוז'], [tkd[2], 'תשרי'], [tkd[3], 'טבת']];
      ctx.fillStyle = cv('--ill-muted');
      for (const [d] of TEKUFOT) {
        const q = scr(orbit(d));
        ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, 2 * Math.PI); ctx.fill();
      }
      // ── הארץ ביומה ──
      const dayY = ((this.dayY % spn.days) + spn.days) % spn.days;
      const E = orbit(dayY), p = scr(E);
      const sv = norm3([-E[0], -E[1], -E[2]]);          // כיוון השמש מן הארץ
      const eps = 23.44 * Math.PI / 180;
      const N3 = [-Math.sin(eps), 0, Math.cos(eps)];    // ציר הסיבוב — קבוע בחלל
      // קו האורך של הצופה במישור המשווה — u (ראו "הסיבוב היומי" להלן); נחשב
      // כאן כי במלוא הבמה הטקסטורה של הכדור מיושרת אליו
      let u;
      { const svn = dot3(sv, N3);
        const en = norm3([sv[0] - svn * N3[0], sv[1] - svn * N3[1], sv[2] - svn * N3[2]]);
        const wn = cross3(N3, en);
        const hr = (hourAng || 0) * Math.PI / 180, ch = Math.cos(hr), sh = Math.sin(hr);
        u = [en[0] * ch + wn[0] * sh, en[1] * ch + wn[1] * sh, en[2] * ch + wn[2] * sh]; }
      // נקודה על פני הכדור (וקטור יחידה) → מסך
      const sph = P => ({ x: p.x + er * dot3(P, EX), y: p.y - er * dot3(P, EUP) });
      // קרן השמש — עד שפת הכדור בלבד. קודם נמשכה עד מרכז הכדור, וממילא חצתה
      // תמיד את קו המשווה ולא ניתן היה לראות בה מעל איזה קו רוחב השמש עומדת.
      { const dx = p.x - cx, dy = p.y - cy, m = Math.hypot(dx, dy) || 1;
        ctx.strokeStyle = cv('--ill-ray'); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x - dx / m * er, p.y - dy / m * er); ctx.stroke(); }
        // הכדור ביבשותיו: היטל [EX,EUP,EV] של האיור, ציר הקטבים N3, וקו האורך
      // הנמדד מ-u (i) מזרחה (j = N3×u) — כך נקודת הצופה נופלת על מקומו במפה
      // (lonOff = קו האורך שלו). הצללת היום־לילה נעשית במצייר עצמו.
      renderGlobe(ctx, p.x, p.y, er, [EX, EUP, EV], [u, cross3(N3, u), N3], sv,
        this.lon * Math.PI / 180, { lats: [-23.44, 23.44], emphLat: this.lat * Math.PI / 180 });
      // ── קו המשווה — היטל המעגל הניצב לציר ──
      // דו-גוני (בהיר מלא ומעליו קווקוו כהה) כדי שייראה על צד היום ועל צד
      // הלילה ובשתי פלטות האיור; החצי הרחוק עמום.
      { const w1 = norm3(cross3(N3, EV)), w2 = cross3(N3, w1);
        const pts = [];
        for (let i = 0; i <= 72; i++) {
          const t = 2 * Math.PI * i / 72;
          const P = [w1[0]*Math.cos(t) + w2[0]*Math.sin(t), w1[1]*Math.cos(t) + w2[1]*Math.sin(t),
                     w1[2]*Math.cos(t) + w2[2]*Math.sin(t)];
          pts.push({ q: sph(P), near: dot3(P, EV) >= 0 });
        }
        const run = near => { ctx.beginPath();
          for (let i = 0; i < pts.length - 1; i++) {
            if (pts[i].near !== near || pts[i+1].near !== near) continue;
            ctx.moveTo(pts[i].q.x, pts[i].q.y); ctx.lineTo(pts[i+1].q.x, pts[i+1].q.y);
          } ctx.stroke(); };
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3.2; run(true);
        ctx.strokeStyle = 'rgba(18,24,44,0.95)'; ctx.lineWidth = 1.6;
        ctx.setLineDash([2.5, 2.5]); run(true); ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(160,170,190,0.45)'; ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]); run(false); ctx.setLineDash([]); }
      // ── הסיבוב היומי — קו האורך של הצופה ──────────────────────────
      // עד כאן היה הכדור עומד באיור, וסיבובו היומי נזכר בהסבר בלבד. הקו
      // האדום הוא קו האורך של הצופה והנקודה שעליו מקומו ממש; שניהם מקיפים
      // את הציר פעם ביממה. כשהם פונים אל השמש — שם חצות היום, וכשהם מנגד —
      // חצות הלילה. הזווית נגזרת מזוית השעה האמיתית של השמש: מרידיאן
      // חצות היום הוא הכיוון שבמישור המשווה הפונה אל השמש, ומרידיאן הצופה
      // מרוחק ממנו כשיעור זוית השעה — בכיוון הסיבוב, שהוא נגד כיוון השעון מן הקוטב
      // הצפוני. משום כך בשעה 18:00 (H=90°) הצופה רבע-סיבוב אחרי חצות היום.
      { let prev = null;
        for (let i = 0; i <= 24; i++) {                 // חצי המרידיאן שהצופה עליו — מקוטב לקוטב
          const t = -Math.PI / 2 + Math.PI * i / 24, ct = Math.cos(t), stt = Math.sin(t);
          const P = [u[0] * ct + N3[0] * stt, u[1] * ct + N3[1] * stt, u[2] * ct + N3[2] * stt];
          const q = sph(P), near = dot3(P, EV) >= 0;
          if (prev) {
            const vis = prev.near && near;
            ctx.strokeStyle = vis ? 'rgba(255,110,90,0.95)' : 'rgba(255,110,90,0.28)';
            ctx.lineWidth = (vis ? 1.4 : 1) * 1.5;
            ctx.beginPath(); ctx.moveTo(prev.q.x, prev.q.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
          prev = { q, near };
        }
        const la = this.lat * Math.PI / 180, cl = Math.cos(la), sl = Math.sin(la);
        const Po = [u[0] * cl + N3[0] * sl, u[1] * cl + N3[1] * sl, u[2] * cl + N3[2] * sl];
        const qo = sph(Po);                             // מקום הצופה — מלא כשהוא לצדנו, טבעת כשהוא מנגד
        ctx.beginPath(); ctx.arc(qo.x, qo.y, 4, 0, 2 * Math.PI);
        if (dot3(Po, EV) >= 0) { ctx.fillStyle = '#ff5a4d'; ctx.fill(); }
        else { ctx.strokeStyle = 'rgba(255,90,77,0.85)'; ctx.lineWidth = 1.1; ctx.stroke(); } }

      // ── ציר הסיבוב ──
      const pn = sph(N3), ps = sph([-N3[0], -N3[1], -N3[2]]);
      // הציר נמשך מעבר לכדור — שיעור קבוע בפיקסלים ולא יחסי, שלא יימשך
      // למרחק (הכדור גדול), והשמות מיד אחריו
      const axK = 1 + 16 / er, lbK = 1 + (16 + fs) / er;
      ctx.strokeStyle = cv('--ill-text'); ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + (pn.x - p.x) * axK, p.y + (pn.y - p.y) * axK);
      ctx.lineTo(p.x + (ps.x - p.x) * axK, p.y + (ps.y - p.y) * axK);
      ctx.stroke();
      // ── הנקודה שהשמש עומדת מעליה ──
      // היא הקישור בין האיור ובין השורה שמתחתיו: בתקופות ניסן ותשרי היא על קו
      // המשווה ממש, ובתמוז ובטבת על קווי ההיפוך. כשהיא בצדו הרחוק של הכדור
      // (הארץ בין הצופה ובין השמש) היא מסומנת כטבעת ריקה.
      { const q = sph(sv), vis = dot3(sv, EV) >= 0;
        ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, 2 * Math.PI);
        if (vis) { ctx.fillStyle = '#ffd257'; ctx.fill(); ctx.strokeStyle = 'rgba(60,40,0,0.8)'; }
        else { ctx.strokeStyle = 'rgba(255,210,87,0.85)'; }
        ctx.lineWidth = 1.1; ctx.stroke(); }
      // סימון הכיוונים על הכדור: צ/ד בקצות הציר. מזרח ומערב אינם מסומנים —
      // אינם נקודות קבועות באיור, שהרי הכדור מסתובב סביב הציר פעם ביממה.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = cv('--ill-text');
        ctx.font = 'bold ' + fs + 'px sans-serif';
      ctx.fillText(T('צפון'), p.x + (pn.x - p.x) * lbK, p.y + (pn.y - p.y) * lbK);
      ctx.fillText(T('דרום'), p.x + (ps.x - p.x) * lbK, p.y + (ps.y - p.y) * lbK);
      // שמות התקופות — בקצות המסלול האופקיים (תמוז וטבת) הצמודים לשולי
      // הקנבס השם נכתב מעל הנקודה, שלא ייחתך בשוליים ולא ייבלע בכדור
      ctx.font = fs + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = cv('--ill-muted');
      // מעבר לקצה הציר (16px) ולשם הרוח שאחריו, שלא יתלכדו
      const gap = er + 16 + 2.4 * fs;
      for (const [d, n] of TEKUFOT) {
        const q = scr(orbit(d)), side = Math.abs(q.x - cx) > a * 0.7;
        const lx = side ? Math.min(Math.max(q.x, X + 22), X + W - 22) : q.x;
        const ly = side ? q.y - gap : q.y + (q.y - cy) / b * gap;   // מחוץ לכדור ולאותיות שבקצות הציר
        ctx.fillText(T(n), lx, ly);
      }
      // השורה החיה בראש הבמה: קו הרוחב שהשמש ניצבת מעליו כעת; ומקרא הסימונים בתחתית
      const now = T('השמש עומדת כעת מעל קו רוחב') + ' ' + fmtNS(dec) +
        (Math.abs(dec) < 0.05 ? ' — ' + T('קו המשווה') : '');
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 13px sans-serif';
      ctx.fillText(now, cx, Y + 10);
      ctx.textBaseline = 'bottom'; ctx.fillStyle = cv('--ill-muted'); ctx.font = '11px sans-serif';
      ctx.fillText(T('הקו האדום — קו האורך של הצופה, והנקודה שעליו מקומו · הנקודה הצהובה — המקום שהשמש ניצבת מעליו'), cx, Y + H - 8);
    },
    season() {
      // מדרום לקו המשוה העונות מהופכות: תקופת תמוז שם חורף ותקופת טבת קיץ.
      // סמוך לקו המשוה (3°±) אין קיץ וחורף — מוצג שם התקופה בלבד.
      const south = this.lat < 0, nearEq = Math.abs(this.lat) <= 3;
      const s = yearSpan(), tk = s.tek || [0, 91.31, 182.62, 273.94];
      const t = ((this.dayY % s.days) + s.days) % s.days;
      if (t < tk[1]) return nearEq ? { n: 'תקופת ניסן', c: '--ill-spring' } : south ? { n: 'סתיו · ניסן', c: '--ill-autumn' } : { n: 'אביב · ניסן', c: '--ill-spring' };
      if (t < tk[2]) return nearEq ? { n: 'תקופת תמוז', c: '--ill-summer' } : south ? { n: 'חורף · תמוז', c: '--ill-winter' } : { n: 'קיץ · תמוז', c: '--ill-summer' };
      if (t < tk[3]) return nearEq ? { n: 'תקופת תשרי', c: '--ill-autumn' } : south ? { n: 'אביב · תשרי', c: '--ill-spring' } : { n: 'סתיו · תשרי', c: '--ill-autumn' };
      return nearEq ? { n: 'תקופת טבת', c: '--ill-winter' } : south ? { n: 'קיץ · טבת', c: '--ill-summer' } : { n: 'חורף · טבת', c: '--ill-winter' };
    },
    hud(Unow, sn) {
      const dec = sn.dec, phi = this.lat;
      const altNow = Math.asin(Unow) * 180 / Math.PI;
      const s = this.season();
      const inst = this.instant();
      $('y_clock').textContent = fmtH(this.hour);
      $('y_tz').textContent = this.tz ? T('השעה במקום הנבחר') : T('זמן שמש ממוצע (משוער)');
      $('y_utc').textContent = fmtUTC(inst);
      hudPlace({ name: 'y_loc', lon: 'y_lonD', lat: 'y_latD', tz: 'y_tzL' },
        { name: this.cityName, lat: this.lat, lon: this.lon, tz: this.tz }, inst);
      $('y_updown').textContent = altNow > 0 ? T('השמש מעל האופק ☀') : T('השמש מתחת לאופק 🌙');
      $('y_alt').textContent = altNow.toFixed(0) + '°';
      // נטיית השמש — זוית השמש מצפון/דרום לקו המשוה
      $('y_dec').textContent = fmtNS(dec);
      // זוית השמש מצפון/דרום למקום הצופה (מרחק זויתי מהזנית בכיוון צפון–דרום)
      $('y_zen').textContent = fmtNS(dec - phi);
      $('y_season').textContent = T(s.n);
      $('y_date').textContent = dayYToDateLabel(this.dayY);
      // התאריך העברי לרגע המוצג במקום הנבחר (אחר השקיעה — "אור ל־" היום הבא)
      if (window.HebrewDate && window.HebrewDate.key) {
        const heKey = window.HebrewDate.key(inst, this.lat, this.lon);
        if (this._heKey !== heKey) {
          this._heKey = heKey;
          window.HebrewDate(inst, this.lat, this.lon).then(x => { if (x && this._heKey === heKey) $('y_date_he').textContent = x; });
        }
      }
      // שעה שמשית אמיתית — מזוית השעה של השמש (חצות אמיתי = 12:00)
      $('y_solar').textContent = fmtH(sn.H / 15 + 12);
      // זריחה/שקיעה/אורך היום/עומק חצות — זמנים אמיתיים (Astronomy Engine,
      // כולל שבירת אור); נפילה לחישוב הסכמטי אם החיפוש נכשל
      const rs = this.riseSet();
      if (rs && rs.rise && rs.set) {
        $('y_rise').textContent = fmtH(this.civilOfDate(rs.rise)) + ' / ' + fmtH(this.civilOfDate(rs.set));
        $('y_daylen').textContent = fmtH((((rs.set - rs.rise) / 3600000) % 24 + 24) % 24);
        $('y_nightlen').textContent = rs.rise2 ? fmtDur((rs.rise2 - rs.set) / 3600000) : '—';
        $('y_fullday').textContent = rs.set2 ? fmtDur((rs.set2 - rs.set) / 3600000, true) : '—';
      } else {
        const cosH = -Math.tan(phi * Math.PI / 180) * Math.tan(dec * Math.PI / 180);
        $('y_rise').textContent = cosH <= -1 ? T('יום תמידי') : cosH >= 1 ? T('לילה תמידי') : '—';
        const dl = A.dayLengthHours(dec, phi);
        $('y_daylen').textContent = fmtH(dl);
        $('y_nightlen').textContent = fmtDur(24 - dl);
        $('y_fullday').textContent = '—';
      }
      $('y_mid').textContent = (rs && rs.midAlt != null ? rs.midAlt
        : Math.asin(A.sunHorizon(180, dec, phi).U) * 180 / Math.PI).toFixed(0) + '°';
    },
    faceLabel() {
      const f = (((this.viewAz + 180) % 360) + 360) % 360;
      const names = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
      const off = ((this.viewAz % 360) + 360) % 360, sgn = off > 180 ? off - 360 : off;
      return T(names[Math.round(f / 45) % 8]) + (sgn ? ` (${sgn > 0 ? '+' : ''}${sgn}°)` : '');
    },
    _syncEye() {
      const b = $('y_eye'); if (!b) return;
      b.classList.toggle('active', this.upObs);
      b.textContent = T(this.upObs ? '↩ ציר הקטבים למעלה' : '👁 זנית הצופה למעלה');
    },

    sync() {
      $('y_spdL').textContent = this.speed; $('y_hourL').textContent = fmtH(this.hour); $('y_dayL').textContent = Math.floor(this.dayY);
      $('y_azL').textContent = this.faceLabel();
      if (document.activeElement !== $('y_hour')) $('y_hour').value = this.hour;
      if (document.activeElement !== $('y_dayY')) $('y_dayY').value = this.dayY;
      // שדות "או לפי תאריך" עוקבים אחרי היום המוצג באיור (ולא נשארים על תאריך
      // ישן) — כך קפיצה של יום אחד מהמקום הנוכחי יוצאת ממנו ולא מהיום שהוזן
      // קודם. שדה בפוקוס או שהוזן ולא אושר אינו נדרס (__fieldLocked).
      const d = dayYToDate(this.dayY), L = window.__fieldLocked || (el => document.activeElement === el);
      if (!L($('y_dd'))) $('y_dd').value = d.getUTCDate();
      if (!L($('y_mm'))) $('y_mm').value = d.getUTCMonth() + 1;
      if (!L($('y_yy'))) $('y_yy').value = d.getUTCFullYear();
      syncOtzRefreshBtn(d);   // הכפתור מופיע כשהתאריך שבאיור התרחק מזה שבכרטיס
    },
    bind() {
      if (this._bound) return; this._bound = true;
      this.goInstant(Date.now(), true);   // ברירת מחדל: היום והשעה הנוכחיים
      $('y_play').onclick = e => { this.playing = !this.playing; this.hintDone = true; e.target.textContent = this.playing ? T('⏸ השהה') : T('▶ הפעל'); };
      $('y_today').onclick = () => { this.goInstant(Date.now(), true); this.playing = false; $('y_play').textContent = T('▶ הפעל'); loadOtzariaTimes(); };
      // חצות אמיתי (מעבר המרידיאן, Astronomy Engine) בשעון האזרחי — בירושלים
      // (חורף) ~11:39, ובשעון קיץ ~12:39; לא 12:00 שעל השעון.
      $('y_noon').onclick = () => {
        const rs = this.riseSet();
        this.hour = rs && rs.noon ? this.civilOfDate(rs.noon) : ((this.civilHour(12) % 24) + 24) % 24;
      };
      $('y_midnight').onclick = () => {
        const rs = this.riseSet();
        this.hour = rs && rs.mid ? this.civilOfDate(rs.mid) : ((this.civilHour(0) % 24) + 24) % 24;
      };
      $('y_speed').oninput = e => this.speed = +e.target.value;
      $('y_hour').oninput = e => { this.hour = +e.target.value; this.playing = false; $('y_play').textContent = T('▶ הפעל'); };
      $('y_dayY').oninput = e => this.dayY = +e.target.value;
      // קביעת היום בשנה לפי תאריך לועזי (כמו בכוכבי הלכת)
      { const d = new Date(); $('y_dd').value = d.getDate(); $('y_mm').value = d.getMonth() + 1; $('y_yy').value = d.getFullYear(); }
      $('y_dateGo').onclick = () => {
        const Y = +$('y_yy').value, M = +$('y_mm').value, D = +$('y_dd').value;
        if (!Y || !M || !D) return;
        const r = dayYFromDate(Y, M, D);
        this.dayY = r.dayY;
        $('y_yy').value = r.year;   // שנה מחוץ לטווח נצמדת לגבולו
        loadOtzariaTimes();   // במצב החדש כרטיס הלוח עוקב אחרי תאריך האיור
      };
      // מיקום הצופה: בחירת עיר קובעת רוחב+אורך; עריכה ידנית מעבירה ל"מותאם אישית"
      // מעבר מקום שומר על אותו רגע פיזי: השעון מוסט בהפרש אזורי הזמן, כך
      // שבחירת ניו יורק בשעה 21:00 בירושלים תציג 14:00 — השעה המקומית שם.
      const reClock = fn => {
        const o = this.tzOff(); fn();
        this.hour = (((this.hour + this.tzOff() - o) % 24) + 24) % 24;
      };
      $('y_city').onchange = e => reClock(() => {
        const opt = e.target.selectedOptions[0], v = e.target.value;
        if (!v) { this.tz = null; this.cityName = 'מותאם אישית'; return; }
        const [la, lo] = v.split(',').map(Number);
        this.lat = la; this.lon = lo; $('y_lat').value = la; $('y_lon').value = lo;
        this.tz = opt.dataset.tz || null; this.cityName = opt.textContent.trim();
      });
      const custom = () => { $('y_city').value = ''; this.tz = null; this.cityName = 'מותאם אישית'; };
      $('y_lat').oninput = e => reClock(() => { this.lat = Math.max(-89, Math.min(89, +e.target.value || 0)); custom(); });
      $('y_lon').oninput = e => reClock(() => { this.lon = Math.max(-180, Math.min(180, +e.target.value || 0)); custom(); });
      $('y_auto').onchange = e => this.auto = e.target.checked;
      this._syncEye();
      $('y_rotR').onclick = () => { this.viewAz = (this.viewAz + 10) % 360; };
      $('y_rotL').onclick = () => { this.viewAz = (this.viewAz - 10 + 360) % 360; };
      $('y_rot0').onclick = () => { this.viewAz = 90; this.viewEl = 20; this.upObs = false; this._syncEye(); };
      // "זנית הצופה למעלה" בגלגל הנטוי — מתג הגלגול (ראו drawWheel). בהדלקתו
      // מוצב המבט מן המערב אל המזרח (viewAz = 180) ובגובה האופק (viewEl = 0),
      // שהיא התמונה המוכרת: האופק מאוזן, ציר הקטבים נטוי כקו הרוחב (בקו
      // המשווה מאוזן ממש), והשמש שמעל האופק עומדת מעל הארץ כמראה העין.
      $('y_eye').onclick = () => {
        this.upObs = !this.upObs;
        if (this.upObs) { this.viewAz = 180; this.viewEl = 0; }
        this._syncEye();
      };
      // לחצני התקופות — קפיצה אל רגע התקופה האמיתי (שוויון/היפוך), בתאריך
      // ובשעון האזרחיים של המקום הנבחר, כך שהשמש עומדת בדיוק על קו השוויון או
      // ההיפוך. dayY נגזר מהרגע עצמו — לא במיפוי המחזורי של dayYFromDate,
      // שבקצה המחזור (תקופת ניסן, יום 0) היה עוטף את היום אל סוף הפס ומרכיב
      // את שעת התקופה על תאריך של שנה אחרת. instant() בונה את הרגע מהיום
      // ומהשעון האזרחיים — כשהיום האזרחי המקומי שונה מיום ה-UTC מוסטים יום
      // ושעה יחדיו, והרגע נשמר. data-d (רבעי שנת שמואל) — נפילה בלי המנוע.
      document.querySelectorAll('#y_tekTrue button').forEach((b, i) => b.onclick = () => {
        const m = tekufaMoment(i, this.tekYear());
        if (m) this.goInstant(m.getTime(), false);
        else this.dayY = +b.dataset.d;
        loadOtzariaTimes();   // כרטיס הלוח עוקב אחרי תאריך האיור
      });
      // תקופת שמואל ותקופת רב אדא (js/hebrew-calendar.js) — של השנה העברית
      // שתקופת ניסן שלה באביב שנת החמה המוצגת (שנת העוגן ועוד 3760). השורה
      // שמתחת מראה את הרגע ואת מרחקו מן התקופה האמיתית שכנגדו.
      for (const [id, method] of [['y_tekShmuel', 'shmuel'], ['y_tekAda', 'ada']])
        document.querySelectorAll('#' + id + ' button').forEach((b, i) => b.onclick = () => {
          const H = window.HebCal; if (!H || !H.tekufaParts) return;
          const y = this.tekYear();
          const t = H.partsToUTC(H.tekufaParts(method, y + 3760, i));
          this.goInstant(t, false);
          this._tekRef = { spanY: yearSpan().y, y };
          this._tekNote(method, i, t, y);
          loadOtzariaTimes();
        });
      // זמני היום מלוח אוצריא — נטענים בכניסה ללשונית, ברענון, בהחלפת עיר
      // בכרטיס, ובקביעת תאריך באיור (במצב החדש הזמנים עוקבים אחרי תאריך האיור)
      // הרענון גם מיישר את העיר עם האפליקציה (כשלא נבחרה עיר אחרת בכרטיס):
      // רשת ביטחון למקרה ששני האירועים (city_changed / settings.changed) לא הגיעו
      $('yo_refresh').onclick = async () => {
        if (otz.followApp) {
          const name = await fetchAppCity();
          if (name && name !== otz.city) { applyAppCity(name); return; }
        }
        loadOtzariaTimes();
      };
      $('yo_city').onchange = e => { otz.city = e.target.value; otz.followApp = false; loadOtzariaTimes(); };
      loadOtzariaTimes();
      // בורר החלונית: הרקיע / נטיית כדור הארץ / הגלגל הנטוי. הכרטיסים שבלוח
      // הצד המסומנים data-yfor מוצגים לפי החלונית (CSS על yv-tilt / yv-wheel)
      document.querySelectorAll('#view-year [data-yview]').forEach(b => b.onclick = () => {
        document.querySelectorAll('#view-year [data-yview]').forEach(x => x.classList.toggle('active', x === b));
        this.view = b.dataset.yview;
        $('view-year').classList.toggle('yv-tilt', this.view === 'tilt');
        $('view-year').classList.toggle('yv-wheel', this.view === 'wheel');
        $('yearCanvas').style.cursor = this.view === 'tilt' ? 'default' : 'grab';
        clearFitCache(); window.__invalidate && window.__invalidate();
      });
      // גרירת העכבר/מגע לסיבוב התצוגה (~0.5° לכל פיקסל) — בכיפת הרקיע ובגלגל הנטוי;
      // בגלגל הנטוי גרירה מעלה ומטה גם מטה את הציר (גרירה מטה — מבט מלמעלה)
      { const cnv = $('yearCanvas'); let dragX = 0, dragY = 0, dragAz = 0, dragEl = 0, dragging = false; cnv.style.cursor = 'grab';
        cnv.onpointerdown = e => { if (this.view === 'tilt') return; dragging = true; this.hintDone = true; dragX = e.clientX; dragY = e.clientY; dragAz = this.viewAz; dragEl = this.viewEl; cnv.setPointerCapture(e.pointerId); cnv.style.cursor = 'grabbing'; };
        cnv.onpointermove = e => { if (!dragging) return; this.viewAz = (((dragAz + (e.clientX - dragX) * 0.5) % 360) + 360) % 360;
          if (this.view === 'wheel') this.viewEl = ((((dragEl + (e.clientY - dragY) * 0.5) + 180) % 360) + 360) % 360 - 180;
          window.__invalidate && window.__invalidate(); };
        cnv.onpointerup = cnv.onpointercancel = () => { dragging = false; cnv.style.cursor = 'grab'; }; }
    },
  };
  // שמות המזלות כסדרם (טלה ראשון) — לחלונית הגלגל הנטוי; התרגום הדו-לשוני
  // "Aries (טלה)" נפרק לשתי שורות (כבגלגל המזלות)
  const SIGNS = ['טלה','שור','תאומים','סרטן','אריה','בתולה','מאזניים','עקרב','קשת','גדי','דלי','דגים'];
  function signLabel(ctx, label, x, y, fs) {
    const m = /^(.*\S) \((.+)\)$/.exec(label);
    if (!m) { ctx.fillText(label, x, y); return; }
    const f = ctx.font;
    ctx.fillText(m[1], x, y - fs * 0.42);
    ctx.font = f.replace(/\d+(\.\d+)?px/, Math.max(8, fs - 2) + 'px');
    ctx.fillText(m[2], x, y + fs * 0.62);
    ctx.font = f;
  }
  function withA(col, a) { // הוספת אלפא לצבע hex/rgb שנקרא מ-CSS
    if (col.startsWith('#')) { const n = parseInt(col.slice(1, 7), 16); return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`; }
    const m = col.match(/\d+(\.\d+)?/g); return m ? `rgba(${m[0]},${m[1]},${m[2]},${a})` : col;
  }
  function fmtH(h) { const m = Math.round((((h % 24) + 24) % 24) * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  // זוית בכיוון צפון/דרום — הערך המוחלט ואחריו הצד
  function fmtNS(deg) {
    const a = Math.abs(deg).toFixed(1) + '°';
    return Math.abs(deg) < 0.05 ? a : a + ' ' + (deg > 0 ? T('צפון') : T('דרום'));
  }
  // היסט אזור זמן לתצוגה: UTC+3, UTC−4:30
  // משך בשעות → "ש:דד" (או "ש:דד:שש" עם שניות) — בלי גלישה ב-24 שעות, שלא כ-fmtH
  function fmtDur(h, secs) {
    const t = Math.round(Math.max(0, h) * (secs ? 3600 : 60));
    const pad = n => String(n).padStart(2, '0');
    return secs ? Math.floor(t / 3600) + ':' + pad(Math.floor(t / 60) % 60) + ':' + pad(t % 60)
      : Math.floor(t / 60) + ':' + pad(t % 60);
  }
  function fmtOff(h) {
    const s = h < 0 ? '−' : '+', a = Math.abs(h), m = Math.round((a % 1) * 60);
    return 'UTC' + s + Math.floor(a) + (m ? ':' + String(m).padStart(2, '0') : '');
  }

  // טקסטורת כדור הארץ נדגמת פעם אחת מהתמונה (equirectangular) למערך פיקסלים, ומשם דוגמים לכל פיקסל בכדור.
  let _earthTex = null, _globeBuf = null;
  function earthTexture() {
    if (_earthTex) return _earthTex;
    const im = IMG.globe;
    if (!(im.complete && im.naturalWidth)) return null;
    const w = im.naturalWidth, h = im.naturalHeight;
    const oc = document.createElement('canvas'); oc.width = w; oc.height = h;
    const octx = oc.getContext('2d'); octx.drawImage(im, 0, 0);
    _earthTex = { data: octx.getImageData(0, 0, w, h).data, w, h };
    return _earthTex;
  }

  // ── מְצַיֵּר הכדור — משותף לכיפת השמיים ולאיור המסלול ─────────────────
  // היטל אורתוגרפי של הספֵרה, פיקסל-אחר-פיקסל: דגימת מפת עולם (equirectangular)
  // והצללת יום/לילה לפי כיוון השמש; ומעליו רשת קווי אורך/רוחב וקטורית.
  // frame = [ex, eup, ev] — שלושה צירים אורתונורמליים במערכת הקורא: ex→ימינה
  // במסך, eup→מעלה, ev→אל הצופה (עומק). axes = [i, j, k] — צירי כדור הארץ
  // באותה מערכת: k ציר הקטבים (אל הקוטב הצפוני), i קו האורך שממנו נמדד
  // lonP, j = k×i (מזרחה). sN — כיוון השמש (יחידה). lonOff — היסט הטקסטורה:
  // נקודה שקו האורך הגאוגרפי שלה λ נדגמת כאשר lonP + lonOff = λ.
  // opts.lats — קווי הרוחב שברשת; opts.emphLat — קו רוחב מודגש (של הצופה).
  // מחזיר את פונקציות ההיטל (sx, sy) לסימונים שהקורא מוסיף מעל הכדור.
  function renderGlobe(ctx, cx, cy, r, frame, axes, sN, lonOff, opts) {
    const [ex, eup, ev] = frame, [ii, jj, k] = axes;
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const sx = P => cx + r * dot(P, ex);
    const sy = P => cy - r * dot(P, eup);
    const surf = (la, lo) => {
      const cl = Math.cos(la), sl = Math.sin(la), co = Math.cos(lo), so = Math.sin(lo);
      return [cl*(co*ii[0] + so*jj[0]) + sl*k[0], cl*(co*ii[1] + so*jj[1]) + sl*k[1], cl*(co*ii[2] + so*jj[2]) + sl*k[2]];
    };

    // ── גוף הכדור: טקסטורה ממופה לספֵרה + הצללת יום/לילה (לחוצץ חוץ-מסך, ואז מצוירת על הקנבס) ──
    const tex = earthTexture();
    const dpr = (ctx.getTransform ? ctx.getTransform().a : (window.devicePixelRatio || 1)) || 1;
    if (tex) {
      const px = Math.max(2, Math.round(2 * r * dpr)), C = px / 2, half = px / 2;
      if (!_globeBuf) _globeBuf = document.createElement('canvas');
      if (_globeBuf.width !== px) { _globeBuf.width = px; _globeBuf.height = px; }
      const gctx = _globeBuf.getContext('2d');
      const img = gctx.createImageData(px, px), out = img.data;
      const td = tex.data, tw = tex.w, th = tex.h, T2 = Math.PI * 2;
      const e0=ex[0],e1=ex[1],e2=ex[2], u0=eup[0],u1=eup[1],u2=eup[2], v0=ev[0],v1=ev[1],v2=ev[2];
      const k0=k[0],k1=k[1],k2=k[2], i0=ii[0],i1=ii[1],i2=ii[2], j0=jj[0],j1=jj[1],j2=jj[2], s0=sN[0],s1=sN[1],s2=sN[2];
      for (let yy = 0; yy < px; yy++) {
        const bb = (C - yy - 0.5) / half;
        for (let xx = 0; xx < px; xx++) {
          const aa = (xx + 0.5 - C) / half, rr = aa*aa + bb*bb, o = (yy*px + xx) << 2;
          if (rr > 1) { out[o+3] = 0; continue; }
          const zz = Math.sqrt(1 - rr);
          const Px = aa*e0 + bb*u0 + zz*v0, Py = aa*e1 + bb*u1 + zz*v1, Pz = aa*e2 + bb*u2 + zz*v2;
          const latP = Math.asin(Math.max(-1, Math.min(1, Px*k0 + Py*k1 + Pz*k2)));
          const lonP = Math.atan2(Px*j0 + Py*j1 + Pz*j2, Px*i0 + Py*i1 + Pz*i2);
          let uu = (lonP + lonOff) / T2 + 0.5; uu -= Math.floor(uu);
          let vv = 0.5 - latP / Math.PI; vv = vv < 0 ? 0 : (vv > 0.999999 ? 0.999999 : vv);
          const ti = ((Math.floor(vv*th)*tw) + Math.floor(uu*tw)) << 2;
          const d = Px*s0 + Py*s1 + Pz*s2;            // קוסינוס הזווית לשמש → יום/לילה
          // התמונה כהה יחסית, לכן מבהירים את צד היום (מקדם>1) ומחשיכים יותר את הלילה — להגברת הניגודיות
          const t = d <= -0.06 ? 0 : d >= 0.06 ? 1 : (d + 0.06) / 0.12;
          const shf = 0.16 + 1.19 * t;                // לילה ~0.16, יום ~1.35 (Uint8ClampedArray גוזר אוטומטית)
          out[o] = td[ti]*shf; out[o+1] = td[ti+1]*shf; out[o+2] = td[ti+2]*shf; out[o+3] = 255;
        }
      }
      gctx.putImageData(img, 0, 0);
      ctx.drawImage(_globeBuf, cx - r, cy - r, 2*r, 2*r);
    } else {                                           // נפילה עד שהטקסטורה תיטען
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2*Math.PI); ctx.clip();
      ctx.fillStyle = '#2f6fb0'; ctx.fillRect(cx - r, cy - r, 2*r, 2*r); ctx.restore();
    }

    // ── רשת קווי אורך/רוחב (עדינה) — קווים וקטוריים מעל הכדור, גזורים למעגלו ──
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2*Math.PI); ctx.clip();
    const seg = (P0, P1, emph) => {
      if (dot(P0, ev) < -0.04 && dot(P1, ev) < -0.04) return;       // אחורי לגמרי — דלג
      const lit = dot(P0, sN) + dot(P1, sN) > 0;
      ctx.strokeStyle = emph ? (lit ? 'rgba(255,226,140,0.90)' : 'rgba(255,226,140,0.34)')
                             : (lit ? 'rgba(232,243,255,0.45)' : 'rgba(200,220,250,0.18)');
      ctx.lineWidth = emph ? 1.3 : 0.8;
      ctx.beginPath(); ctx.moveTo(sx(P0), sy(P0)); ctx.lineTo(sx(P1), sy(P1)); ctx.stroke();
    };
    for (const la of (opts.lats || [-60, -30, 0, 30, 60])) {         // קווי רוחב (המשווה מודגש)
      const L = la * Math.PI / 180; let prev = surf(L, 0);
      for (let lo = 8; lo <= 360; lo += 8) { const cur = surf(L, lo*Math.PI/180); seg(prev, cur, la === 0); prev = cur; }
    }
    for (let lo = 0; lo < 360; lo += 30) {                           // קווי אורך (מיושרים למרידיאני המפה)
      const O = lo * Math.PI / 180 - lonOff; let prev = surf(-Math.PI/2, O);
      for (let la = -78; la <= 78; la += 8) { const cur = surf(la*Math.PI/180, O); seg(prev, cur, false); prev = cur; }
    }
    if (opts.emphLat !== undefined && opts.emphLat !== null) {       // קו הרוחב של הצופה — מודגש
      const L = opts.emphLat; let prev = surf(L, 0);
      for (let lo = 8; lo <= 360; lo += 8) { const cur = surf(L, lo*Math.PI/180); seg(prev, cur, true); prev = cur; } }
    ctx.restore();
    // קו מתאר הכדור
    ctx.strokeStyle = cv('--ill-line'); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2*Math.PI); ctx.stroke();
    return { sx, sy, dot };
  }

  // כדור הארץ הקטן במרכז כיפת השמיים. ציר הקטבים מוטה כקו הרוחב של הצופה (זהה ל"ציר העולם" המצויר).
  // סיבוב התצוגה (viewAz) מסובב את הספֵרה ממש, כך שהיבשות מסתובבות יחד עם הרשת.
  // lon = קו האורך של הצופה; הטקסטורה מוסטת כך שנקודת הזנית (הסמן האדום) נופלת בדיוק על מיקומו במפה.
  function drawGlobe(ctx, cx, cy, r, sun, viewAz, lat, lon) {
    const a = viewAz * Math.PI / 180, b = BETA * Math.PI / 180;
    // שלושה צירים אורתונורמליים במערכת (E,N,U). ex שלילי — כי בהיטל הכיפה
    // (proj) מזרח נופל שמאלה במסך, ו-renderGlobe מטיל את ex ימינה
    const ex  = [-Math.cos(a), Math.sin(a), 0];
    const eup = [-Math.sin(a) * Math.sin(b), -Math.cos(a) * Math.sin(b), Math.cos(b)];
    const ev  = [Math.sin(a) * Math.cos(b),  Math.cos(a) * Math.cos(b),  Math.sin(b)];
    // צירי כדור הארץ: k=ציר הקטבים לכיוון קוטב השמים, i=מזרח, j=k×i
    const ph = lat * Math.PI / 180;
    const k = [0, Math.cos(ph), Math.sin(ph)], ii = [1, 0, 0], jj = [0, Math.sin(ph), -Math.cos(ph)];
    // כיוון השמש כווקטור יחידה (פני שטח מוארים כאשר P·sN > 0)
    const m0 = Math.hypot(sun.E, sun.N, sun.U) || 1, sN = [sun.E/m0, sun.N/m0, sun.U/m0];
    // היסט קו-אורך: בזנית lonP=-π/2, ורוצים שתידגם שם נקודת הצופה (lon מעלות מזרחה)
    const lonOff = Math.PI / 2 + lon * Math.PI / 180;
    const G = renderGlobe(ctx, cx, cy, r, [ex, eup, ev], [ii, jj, k], sN, lonOff, { emphLat: ph });
    // סמן הצופה (זנית) — תמיד פונה לצופה
    ctx.fillStyle = '#ff5a4d'; ctx.beginPath(); ctx.arc(G.sx([0,0,1]), G.sy([0,0,1]), 2.6, 0, 2*Math.PI); ctx.fill();
    // קוטב צפון של הכדור (אם פונה לצופה)
    if (G.dot(k, ev) > 0) { ctx.fillStyle = cv('--ill-text'); ctx.beginPath(); ctx.arc(G.sx(k), G.sy(k), 1.8, 0, 2*Math.PI); ctx.fill(); }
  }

  // ════════════════ מיקום כוכבי הלכת ════════════════
  const BODIES = [
    { k: 'sun', n: 'שמש' }, { k: 'moon', n: 'ירח' }, { k: 'mercury', n: 'כוכב חמה' },
    { k: 'venus', n: 'נוגה' }, { k: 'mars', n: 'מאדים' }, { k: 'jupiter', n: 'צדק' },
    { k: 'saturn', n: 'שבתאי' }, { k: 'uranus', n: 'אורנוס' }, { k: 'neptune', n: 'נפטון' },
  ];
  const planets = {
    sky: null, lat: 31.78, lon: 35.24, tz: 'Asia/Jerusalem', cityName: 'ירושלים', _bound: false,
    step() {},
    // היסט אזור הזמן (שעות) לפירוש השעה שבשדות: אזור ה-IANA של המקום הנבחר
    // (כולל שעון קיץ); ב"מותאם אישית" — זמן שמש ממוצע המשוער מקו האורך,
    // כדרך שאר הלשוניות
    tzOffAt(date) {
      const o = tzOffsetHours(this.tz, date);
      return o === null ? Math.round(this.lon / 15) : o;
    },
    // השעה שבשדות היא השעון האזרחי של מקום הצפייה. ההמרה ההפוכה (מקומי→UTC)
    // צריכה את ההיסט של הרגע המבוקש עצמו, שאינו ידוע עדיין — לכן ההיסט מוערך
    // על הקריאה כ-UTC ומעודן פעם אחת; די בכך גם על גבולות שעון הקיץ.
    inputToUTC() {
      const Y = Math.min(2240, +$('p_year').value), M = +$('p_month').value, D = +$('p_day').value, h = +$('p_hour').value, mi = +$('p_min').value;
      const wall = Date.UTC(Y, M - 1, D, h, mi, 0);
      const off = this.tzOffAt(new Date(wall));
      const off2 = this.tzOffAt(new Date(wall - off * 3600000));
      return new Date(wall - off2 * 3600000);
    },
    compute() {
      this.lat = +$('p_lat').value; this.lon = +$('p_lon').value;
      const utc = this.inputToUTC();
      this.sky = A.computeSky(utc, this.lat, this.lon);
      this.legend(); this.note(utc);
    },
    // באיזה שעון פורשה השעה — מוצג מתחת לשדות התאריך
    note(utc) {
      const el = $('p_tzNote'); if (!el) return;
      const off = fmtOff(this.tzOffAt(utc || new Date()));
      el.textContent = this.tz
        ? T('השעה בשעון') + ' ' + T(this.cityName) + ' (' + off + ')'
        : T('השעה בזמן שמש ממוצע המשוער מקו האורך') + ' (' + off + ')';
    },
    draw() {
      const { ctx, W, H } = fit($('planetsCanvas'));
      ctx.clearRect(0, 0, W, H);
      const s = Math.min(W, H), cx = W / 2, cy = H / 2, R = s / 2 - 42;   // השוליים — לתוויות הרוחות ולכיתוב שתחתיהן
      ctx.strokeStyle = cv('--ill-grid'); ctx.lineWidth = 1;
      for (const alt of [30, 60]) { const rr = (90 - alt) / 90 * R; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
      ctx.strokeStyle = cv('--ill-horizon'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
      ctx.fillStyle = cv('--ill-text'); ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(T('צפון'), cx, cy - R - 14); ctx.fillText(T('דרום'), cx, cy + R + 14);
      ctx.fillText(T('מזרח'), cx - R - 16, cy); ctx.fillText(T('מערב'), cx + R + 16, cy);
      ctx.fillStyle = cv('--ill-muted'); ctx.font = '11px sans-serif'; ctx.fillText(T('זניט'), cx + 16, cy - 12);
      // כבחלונית "הירח בשמים" — שלא ייקרא העיגול כמפת הארץ במבט מלמעלה
      ctx.fillText(T('מבט אל-על, הראש לצפון'), cx, cy + R + 31);
      if (!this.sky) return;
      for (const b of BODIES) {
        const o = this.sky[b.k]; if (o.alt <= 0) continue;
        const rr = (90 - o.alt) / 90 * R, x = cx - rr * Math.sin(o.az * Math.PI / 180), y = cy - rr * Math.cos(o.az * Math.PI / 180);
        const im = IMG.planets[b.k]; let w = b.k === 'sun' ? 28 : (b.k === 'saturn' ? 34 : 22), h = im.naturalWidth ? w * im.naturalHeight / im.naturalWidth : w;
        sprite(ctx, im, x, y, w, h);
        ctx.fillStyle = cv('--ill-text'); ctx.font = '12px sans-serif'; ctx.textBaseline = 'top'; ctx.fillText(T(b.n), x, y + h / 2 + 2);
        ctx.textBaseline = 'middle';
      }
    },
    legend() {
      const L = $('p_legend'); L.innerHTML = '';
      for (const b of BODIES) {
        const o = this.sky[b.k], up = o.alt > 0;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:3px 4px;font-size:0.72em;' + (up ? '' : 'opacity:.45');
        row.innerHTML = `<img src="${AS['planet_' + b.k]}" style="width:20px;height:20px;object-fit:contain" alt=""><span style="flex:1">${T(b.n)}</span>` +
          `<span style="direction:ltr;opacity:.75">${up ? ('h ' + o.alt.toFixed(0) + '° · az ' + o.az.toFixed(0) + '°') : T('מתחת לאופק')}</span>`;
        L.appendChild(row);
      }
    },
    // מילוי השדות בשעה הנוכחית — בשעון המקום הנבחר, לא בשעון המכשיר
    setNow() {
      const now = new Date();
      const d = new Date(now.getTime() + this.tzOffAt(now) * 3600000);   // השעון המקומי כקריאת-UTC
      $('p_day').value = d.getUTCDate(); $('p_month').value = d.getUTCMonth() + 1; $('p_year').value = d.getUTCFullYear();
      $('p_hour').value = d.getUTCHours(); $('p_min').value = d.getUTCMinutes();
    },
    bind() {
      if (this._bound) return; this._bound = true;
      $('p_lat').value = 31.78; $('p_lon').value = 35.24; this.setNow();
      $('p_go').onclick = () => this.compute();
      $('p_now').onclick = () => { this.setNow(); this.compute(); };
      // בחירת עיר קובעת רוחב+אורך+אזור זמן; עריכה ידנית של הקואורדינטות
      // מעבירה ל"מותאם אישית" (ואז השעה מפורשת בזמן שמש ממוצע מקו האורך)
      $('p_city').onchange = e => {
        const opt = e.target.selectedOptions[0], v = e.target.value;
        if (!v) { this.tz = null; this.cityName = 'מותאם אישית'; this.compute(); return; }
        const [la, lo] = v.split(',').map(Number);
        $('p_lat').value = la; $('p_lon').value = lo;
        this.tz = opt.dataset.tz || null; this.cityName = opt.textContent.trim();
        this.compute();
      };
      const pCustom = () => { $('p_city').value = ''; this.tz = null; this.cityName = 'מותאם אישית'; };
      $('p_lat').oninput = pCustom;
      $('p_lon').oninput = pCustom;
      this.compute();
    },
  };

  // החלפת שפה: מקרא כוכבי הלכת וכרטיס זמני הלוח נבנים באירוע — מרעננים
  planets.onLanguage = function () { if (this.sky) { this.legend(); this.note(); } };
  year.onLanguage = function () { if (this._bound) { this._syncEye(); loadOtzariaTimes(); } };

  // תוויות הקטבים על גלובוס מסתובב (ליקויים, קו התאריך). proj(lat, lon) → {x, y, vis}.
  // הגלובוסים הללו מסתובבים לא רק סביב צירם, וכשמרכז המבט קרוב לקוטב קשה למי
  // שאינו מכיר את מפת העולם להתמצא בלעדיהן. התווית מוסטת מעט מן הקוטב פנימה,
  // כלפי מרכז הכדור, כדי שלא תיחתך בשפה.
  function poleLabels(ctx, proj, cx, cy) {
    const T = s => (window.I18N ? window.I18N.t(s) : s);
    ctx.save();
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [lat, txt] of [[90, 'קוטב צפוני'], [-90, 'קוטב דרומי']]) {
      const p = proj(lat, 0);
      if (!p.vis) continue;
      // הקוטב הצפוני מוטל תמיד במרכז או מעליו, והדרומי — במרכז או מתחתיו. קרוב
      // למרכז המבט (שם נערמות תוויות אחרות, כבקו התאריך) התווית נדחקת החוצה,
      // ובשאר המקרים — מעט פנימה, שלא תיחתך בשפת הכדור.
      const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy);
      let x, y;
      if (d < 60) { x = p.x; y = p.y + (lat > 0 ? -1 : 1) * Math.max(16, 60 - d); }
      else { x = p.x + dx / d * 14; y = p.y + dy / d * 14; }
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, 2 * Math.PI); ctx.fill();
      const s = T(txt), w = ctx.measureText(s).width + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w / 2, y - 8, w, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillText(s, x, y);
    }
    ctx.restore();
  }

  return { moon, year, planets, clearColorCache, clearFitCache, stageLayout, poleLabels, fmtAtPlace, hudPlace, fmtUTC };
})();
