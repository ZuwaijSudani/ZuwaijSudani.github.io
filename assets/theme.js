/* الوضع الداكن: يتبع النظام افتراضياً، وزر #themeBtn يحفظ اختيار الزائر (فاتح/داكن) على جهازه. يُحمَّل في <head> لتفادي الوميض. */
(function () {
  var KEY = 'zs-theme', d = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function isDark() { var v = stored(); return v === 'dark' || (v !== 'light' && !!(mq && mq.matches)); }
  function apply() {
    var dark = isDark();
    d.setAttribute('data-theme', dark ? 'dark' : 'light');
    var b = document.getElementById('themeBtn');
    if (b) { b.textContent = dark ? '☀️' : '🌙'; b.setAttribute('aria-label', dark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'); b.title = b.getAttribute('aria-label'); }
  }
  apply();
  if (mq && mq.addEventListener) mq.addEventListener('change', apply);
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('themeBtn');
    if (b) b.addEventListener('click', function () { try { localStorage.setItem(KEY, isDark() ? 'light' : 'dark'); } catch (e) {} apply(); });
    apply();
  });
})();
