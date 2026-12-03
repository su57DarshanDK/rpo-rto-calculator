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
  if (prefersReducedMotion()) return;
  const cards = document.querySelectorAll('.kpi-card');

  cards.forEach((card) => {
    let rafId = null;

    card.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (rafId) cancelAnimationFrame(rafId);

      rafId = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        const rotateY = (px * 6).toFixed(2);
        const rotateX = (-py * 6).toFixed(2);
        card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
      });
    });

    card.addEventListener('pointerleave', () => {
      if (rafId) cancelAnimationFrame(rafId);
      card.style.transform = '';
    });
  });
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
