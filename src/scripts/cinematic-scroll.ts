/**
 * GSAP + ScrollTrigger Cinematic Choreography Engine.
 *
 * Uses 100% native OS/browser scrolling (zero wheel hijacking, zero sluggishness)
 * paired with GSAP ScrollTrigger scrub smoothing (0.5s catch-up inertia),
 * ScrollTrigger.batch() reveals, and gsap.matchMedia() tiered reduced-motion.
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface PillGeometry {
  t: number;
  l: number;
  r: number;
  b: number;
  ph: number;
  k0: number;
  cx: number;
  cy: number;
}

export function initCinematicScroll(): void {
  if (typeof window === 'undefined') return;

  const root = document.querySelector<HTMLElement>('main');
  if (!root) return;

  // Smooth anchor jumps ONLY on explicit click (never on global html, so scroll stays 1:1)
  document.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash.length < 2) return;
    const target = document.querySelector(hash);
    if (!target) return;
    event.preventDefault();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  });

  // -------------------------------------------------------------------------
  // 1. Smart Architectural Datum Axis Masking (debounced on load & resize only)
  // -------------------------------------------------------------------------
  const axes = Array.from(root.querySelectorAll<HTMLElement>('[data-axis]'));
  const mobileMQ = window.matchMedia('(max-width: 767px)');

  const updateAxes = () => {
    if (mobileMQ.matches || !axes.length) return;
    axes.forEach((axis) => {
      const parent = axis.parentElement;
      if (!parent) return;
      const aRect = axis.getBoundingClientRect();
      if (!aRect.height) return;
      const midX = aRect.left + aRect.width / 2;
      const gaps: [number, number][] = [];

      parent
        .querySelectorAll<HTMLElement>(
          'p, h1, h2, h3, blockquote, li, figcaption, a, button, span, .showcase-media, figure, .wordmark',
        )
        .forEach((node) => {
          const isWordmark = node.classList.contains('wordmark');
          if (
            node.closest('[data-axis], [data-st-layer], .sr-only') ||
            (!isWordmark && node.closest('[aria-hidden="true"]')) ||
            node.offsetParent === null
          ) {
            return;
          }
          const isVisual =
            isWordmark || node.classList.contains('showcase-media') || node.tagName === 'FIGURE';
          const hasText =
            isVisual ||
            Array.from(node.childNodes).some(
              (cn) => cn.nodeType === 3 && (cn.nodeValue || '').trim().length > 0,
            );
          if (!hasText) return;
          const rect = node.getBoundingClientRect();
          const padX = isVisual ? 28 : 4;
          if (rect.left > midX + padX || rect.right < midX - padX || !rect.height) return;
          const padY = isVisual ? 36 : 12;
          gaps.push([rect.top - aRect.top - padY, rect.bottom - aRect.top + padY]);
        });

      if (!gaps.length) {
        axis.style.maskImage = '';
        axis.style.removeProperty('-webkit-mask-image');
        return;
      }

      gaps.sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const gap of gaps) {
        const prev = merged[merged.length - 1];
        if (prev && gap[0] <= prev[1] + 40) prev[1] = Math.max(prev[1], gap[1]);
        else merged.push([gap[0], gap[1]]);
      }

      const stops = ['#000 0px'];
      for (const [top, bottom] of merged) {
        stops.push(
          `#000 ${Math.max(0, Math.round(top))}px`,
          `transparent ${Math.max(0, Math.round(top))}px`,
          `transparent ${Math.round(bottom)}px`,
          `#000 ${Math.round(bottom)}px`,
        );
      }
      const mask = `linear-gradient(to bottom, ${stops.join(', ')})`;
      axis.style.maskImage = mask;
      axis.style.setProperty('-webkit-mask-image', mask);
    });
  };

  // -------------------------------------------------------------------------
  // 2. Image Curtain Reveals (waits for decode so images never animate blank)
  // -------------------------------------------------------------------------
  const revealImgs = Array.from(root.querySelectorAll<HTMLImageElement>('img[data-reveal-img]'));
  const reducedNow = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!reducedNow && revealImgs.length) {
    revealImgs.forEach((img) => img.classList.add('rv-img'));
    const revealImg = (img: HTMLImageElement & { _rv?: boolean }) => {
      if (img._rv) return;
      img._rv = true;
      const done = () => {
        img.classList.add('in');
        window.setTimeout(() => img.classList.remove('rv-img', 'in', 'rv-wait'), 1200);
      };
      if (img.complete && img.naturalWidth > 0) {
        done();
      } else {
        img.classList.add('rv-wait');
        img.addEventListener(
          'load',
          () => (img.decode ? img.decode() : Promise.resolve()).then(done, done),
          { once: true },
        );
        img.addEventListener('error', done, { once: true });
      }
    };

    ScrollTrigger.batch(revealImgs, {
      start: 'top 92%',
      once: true,
      onEnter: (batch) => batch.forEach((el) => revealImg(el as HTMLImageElement)),
    });
  }

  // -------------------------------------------------------------------------
  // 3. GSAP MatchMedia — Tiered Motion (Full Motion vs Reduced Motion)
  // -------------------------------------------------------------------------
  const mm = gsap.matchMedia();

  mm.add(
    {
      motionOK: '(prefers-reduced-motion: no-preference)',
      motionReduce: '(prefers-reduced-motion: reduce)',
      isDesktop: '(min-width: 768px)',
    },
    (context) => {
      const { motionOK, isDesktop } = context.conditions ?? {};

      // A. Batched Editorial Typography & Stat Reveals (GPU transform + opacity only)
      const revealEls = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal], [data-rise]'));
      if (revealEls.length) {
        gsap.set(revealEls, motionOK ? { opacity: 0, y: 24 } : { opacity: 0 });
        ScrollTrigger.batch(revealEls, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: motionOK ? 0.72 : 0.18,
              ease: 'power3.out',
              stagger: motionOK ? 0.06 : 0,
              clearProps: 'transform,opacity',
            });
          },
        });
      }

      // B. Numeric Counters ([data-count])
      root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
        const to = parseFloat(el.dataset.count || '0');
        const from = parseFloat(el.dataset.from || '0');
        const suffix = el.dataset.suffix || '';
        if (!motionOK) {
          el.textContent = `${Math.round(to)}${suffix}`;
          return;
        }
        const obj = { val: from };
        gsap.to(obj, {
          val: to,
          duration: 1.0,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
          onUpdate: () => {
            el.textContent = `${Math.round(obj.val)}${suffix}`;
          },
        });
      });

      // C. Hero Scroll Parallax + Zoom + Wordmark Drift
      const hero = root.querySelector<HTMLElement>('[data-hero]');
      const heroMedia = root.querySelector<HTMLElement>('[data-hero-media]');
      const heroFade = Array.from(root.querySelectorAll<HTMLElement>('[data-hero-fade]'));
      const heroWm = root.querySelector<HTMLElement>('[data-hero-wm]');

      if (hero && motionOK) {
        const heroTl = gsap.timeline({
          scrollTrigger: {
            trigger: hero,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.45,
          },
        });

        if (heroMedia) {
          heroTl.to(heroMedia, { yPercent: 18, scale: 1.12, ease: 'none' }, 0);
        }
        if (heroFade.length) {
          heroTl.to(heroFade, { opacity: 0, y: -28, duration: 0.55, ease: 'none' }, 0);
        }
        if (heroWm) {
          heroTl.to(heroWm, { y: isDesktop ? -28 : -10, opacity: 0.35, ease: 'none' }, 0);
        }
      }

      // D. Pinned Architectural Manifesto (Brisk 115% pin + Pill-to-Fullscreen Reveal)
      const stPin = root.querySelector<HTMLElement>('[data-pin="statement"]');
      const stInner = stPin?.querySelector<HTMLElement>('[data-pin-inner]') ?? null;
      const stPill = root.querySelector<HTMLImageElement>('[data-st-pill]');
      const stLayer = root.querySelector<HTMLElement>('[data-st-layer]');
      const stLayerImg = root.querySelector<HTMLImageElement>('[data-st-layer-img]');
      const stOver = root.querySelector<HTMLElement>('[data-st-over]');
      const stFade = Array.from(root.querySelectorAll<HTMLElement>('[data-st-fade]'));

      if (stPin && stInner && stPill && stLayer && stLayerImg) {
        if (!motionOK) {
          // Tier 2 reduced-motion: static clean layout with gentle reveal of the architectural frame
          gsap.set(stLayer, { autoAlpha: 0 });
          ScrollTrigger.create({
            trigger: stPin,
            start: 'top 35%',
            once: true,
            onEnter: () => {
              gsap.to(stLayer, { autoAlpha: 1, duration: 0.25, ease: 'power1.out' });
              if (stOver) gsap.to(stOver, { opacity: 1, duration: 0.25, ease: 'power1.out' });
            },
          });
        } else {
          let geom: PillGeometry | null = null;

          const measurePill = () => {
            const innerRect = stInner.getBoundingClientRect();
            const pillRect = stPill.getBoundingClientRect();
            const nw = stLayerImg.naturalWidth || stPill.naturalWidth || 1600;
            const nh = stLayerImg.naturalHeight || stPill.naturalHeight || 900;
            const W = innerRect.width;
            const H = innerRect.height;
            if (!W || !H) return;

            const pillScale = Math.max(pillRect.width / nw, pillRect.height / nh);
            const fullScale = Math.max(W / nw, H / nh);
            const fullW = nw * fullScale;
            const fullH = nh * fullScale;
            const left = (W - fullW) * 0.5;
            const top = (H - fullH) * 0.5;

            stLayerImg.style.left = `${left.toFixed(1)}px`;
            stLayerImg.style.top = `${top.toFixed(1)}px`;
            stLayerImg.style.width = `${fullW.toFixed(1)}px`;
            stLayerImg.style.height = `${fullH.toFixed(1)}px`;

            geom = {
              t: pillRect.top - innerRect.top,
              l: pillRect.left - innerRect.left,
              r: innerRect.right - pillRect.right,
              b: innerRect.bottom - pillRect.bottom,
              ph: pillRect.height,
              k0: pillScale / fullScale,
              cx: pillRect.left - innerRect.left + pillRect.width / 2 - (left + fullW / 2),
              cy: pillRect.top - innerRect.top + pillRect.height / 2 - (top + fullH / 2),
            };
          };

          measurePill();
          if (!stLayerImg.complete) {
            stLayerImg.addEventListener('load', measurePill, { once: true });
          }

          ScrollTrigger.create({
            trigger: stPin,
            start: 'top top',
            end: '+=115%',
            pin: true,
            scrub: 0.45,
            invalidateOnRefresh: true,
            onRefresh: measurePill,
            onUpdate: (self) => {
              if (!geom) measurePill();
              if (!geom) return;
              const p = self.progress;

              // Fade manifesto text cleanly in the first 28%
              const introOpacity = Math.max(0, 1 - p / 0.28);
              stFade.forEach((el) => {
                el.style.opacity = introOpacity.toFixed(3);
              });

              if (p <= 0.015) {
                stLayer.style.visibility = 'hidden';
                stPill.style.opacity = '1';
              } else {
                const expand = Math.sin(Math.min(1, (p - 0.02) / 0.56) * (Math.PI / 2));
                const inv = 1 - expand;
                const slowZoom = 1 + 0.05 * Math.max(0, (p - 0.58) / 0.42);
                const scale = (geom.k0 + (1 - geom.k0) * expand) * slowZoom;

                stLayer.style.visibility = 'visible';
                stLayer.style.opacity = '1';
                stPill.style.opacity = '0';
                stLayer.style.clipPath =
                  inv < 0.002
                    ? 'none'
                    : `inset(${(geom.t * inv).toFixed(1)}px ${(geom.r * inv).toFixed(1)}px ${(geom.b * inv).toFixed(1)}px ${(geom.l * inv).toFixed(1)}px round ${((geom.ph / 2) * inv).toFixed(1)}px)`;
                stLayerImg.style.transform = `translate3d(${(geom.cx * inv).toFixed(1)}px, ${(geom.cy * inv).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
              }

              if (stOver) {
                const overP = Math.max(0, Math.min(1, (p - 0.52) / 0.3));
                stOver.style.opacity = overP.toFixed(3);
                stOver.style.transform = `translate3d(0, ${((1 - overP) * 32).toFixed(1)}px, 0)`;
              }
            },
          });
        }
      }

      // E. Staggered Float Parallax Cards ([data-float]) — GPU y translate only, desktop/tablet
      if (motionOK) {
        const mult = isDesktop ? 0.42 : 0.14;
        root.querySelectorAll<HTMLElement>('[data-float]').forEach((el) => {
          const offset = parseFloat(el.dataset.float || '0') * mult;
          if (!offset) return;
          gsap.fromTo(
            el,
            { y: offset },
            {
              y: -offset,
              ease: 'none',
              scrollTrigger: {
                trigger: el,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.55,
              },
            },
          );
        });
      }

      // F. Panoramic Aperture Reveal & Scroll Zoom ([data-pano])
      const pano = root.querySelector<HTMLElement>('[data-pano]');
      const panoImg = root.querySelector<HTMLElement>('[data-pano-img]');
      if (pano && motionOK) {
        gsap.fromTo(
          pano,
          { clipPath: 'inset(0 14% 0 14%)' },
          {
            clipPath: 'inset(0 0% 0 0%)',
            ease: 'none',
            scrollTrigger: {
              trigger: pano,
              start: 'top 92%',
              end: 'top 25%',
              scrub: 0.5,
            },
          },
        );
        if (panoImg) {
          gsap.fromTo(
            panoImg,
            { scale: 1.2 },
            {
              scale: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: pano,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        }
      }

      // G. Closing Full-Bleed Architectural Scroll Zoom ([data-zoom])
      if (motionOK) {
        root.querySelectorAll<HTMLElement>('[data-zoom]').forEach((img) => {
          gsap.fromTo(
            img,
            { scale: 1.18 },
            {
              scale: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: img.closest('section') || img,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.55,
              },
            },
          );
        });
      }
    },
    root,
  );

  // Debounced refresh on font load & resize
  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      updateAxes();
      ScrollTrigger.refresh();
    }, 150);
  };

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('load', () => {
    updateAxes();
    ScrollTrigger.refresh();
  });
  document.fonts?.ready.then(() => {
    updateAxes();
    ScrollTrigger.refresh();
  });

  updateAxes();
}
