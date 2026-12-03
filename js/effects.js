/**
 * Lightweight 3D tilt, scroll reveal, parallax, and KPI pulse effects.
 * Respects prefers-reduced-motion and ensures all content remains visible if disabled.
 */

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function pulseIfChanged(el, nextText) {
  if (!el) return;
  const text = String(nextText);
  if (el.textContent === text) return;
  el.textContent = text;

  if (prefersReducedMotion()) return;
  el.classList.remove('kpi-pulse');
  // Force reflow once only when value actually changed
  void el.offsetWidth;
  el.classList.add('kpi-pulse');
}

function initScrollReveal() {
  const sections = document.querySelectorAll('.reveal-section');
  if (!sections.length) return;

  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
    sections.forEach((sec) => sec.classList.add('is-visible'));
    return;
  }

  document.documentElement.classList.add('js-animations-ready');

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
        } else {
          entry.target.classList.remove('is-visible');
        }
      });
    },
    { threshold: 0.06, rootMargin: '0px 0px -40px 0px' }
  );

  sections.forEach((sec) => {
    const rect = sec.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      sec.classList.add('is-visible');
    }
    observer.observe(sec);
  });
}

function initActiveNavObserver() {
  const navLinks = Array.from(document.querySelectorAll('.nav-link[data-nav]'));
  if (!navLinks.length || typeof IntersectionObserver === 'undefined') return;

  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navLinks.forEach((link) => {
          link.classList.toggle('active', link.getAttribute('data-nav') === id);
        });
      });
    },
    { threshold: 0.25, rootMargin: '-80px 0px -45% 0px' }
  );

  navLinks.forEach((link) => {
    const sec = document.getElementById(link.getAttribute('data-nav'));
    if (sec) sectionObserver.observe(sec);
  });
}

function init3DKpiTilt() {
  if (prefersReducedMotion()) return () => {};
  const tiltCards = Array.from(document.querySelectorAll('.kpi-card, .edu-card'));
  const glowTargets = Array.from(document.querySelectorAll('.kpi-card, .edu-card, .quick-action-btn'));
  const cleanups = [];

  glowTargets.forEach((el) => {
    let rafId = null;
    let cachedRect = null;
    const canTilt = tiltCards.includes(el);

    const onEnter = (e) => {
      if (e.pointerType === 'touch') return;
      cachedRect = el.getBoundingClientRect();
    };

    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      if (!cachedRect) cachedRect = el.getBoundingClientRect();
      const clientX = e.clientX;
      const clientY = e.clientY;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = cachedRect;
        if (!rect || rect.width === 0 || rect.height === 0) return;
        const rx = (clientX - rect.left) / rect.width;
        const ry = (clientY - rect.top) / rect.height;

        el.style.setProperty('--mx', `${(rx * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(ry * 100).toFixed(1)}%`);

        if (canTilt) {
          const rotateY = ((rx - 0.5) * 5.5).toFixed(2);
          const rotateX = (-(ry - 0.5) * 5.5).toFixed(2);
          el.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        }
      });
    };

    const onLeave = () => {
      if (rafId) cancelAnimationFrame(rafId);
      cachedRect = null;
      el.style.transform = '';
      el.style.removeProperty('--mx');
      el.style.removeProperty('--my');
    };

    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);

    cleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    });
  });

  return () => cleanups.forEach((fn) => fn());
}

function initParallax() {
  if (prefersReducedMotion()) return;
  const orbs = Array.from(document.querySelectorAll('[data-parallax-speed]'));
  if (!orbs.length) return;

  let ticking = false;
  const update = () => {
    const scrollY = window.scrollY || 0;
    orbs.forEach((orb) => {
      const speed = Number(orb.getAttribute('data-parallax-speed')) || 0;
      orb.style.setProperty('--parallax-y', `${(scrollY * speed).toFixed(1)}px`);
    });
    ticking = false;
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
}

export function initEffects() {
  initScrollReveal();
  initActiveNavObserver();
  init3DKpiTilt();
  initParallax();
}

export function animateNumericValue(el, targetValue, formatter) {
  if (!el) return;
  const numericTarget = Number(targetValue);
  if (!Number.isFinite(numericTarget)) return;

  const prevAttr = el.dataset.animVal;
  const startVal = prevAttr !== undefined ? Number(prevAttr) : numericTarget;
  el.dataset.animVal = String(numericTarget);

  if (prefersReducedMotion() || prevAttr === undefined || Math.abs(numericTarget - startVal) < 1e-6) {
    el.textContent = formatter(numericTarget);
    return;
  }

  const duration = 380;
  const startTime = performance.now();

  const step = (now) => {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = startVal + (numericTarget - startVal) * eased;
    el.textContent = formatter(current);
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      el.textContent = formatter(numericTarget);
    }
  };

  requestAnimationFrame(step);
}
