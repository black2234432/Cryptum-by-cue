"use client";

import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CircleDollarSign,
  Clock3,
  Crown,
  ShieldCheck,
  Swords,
  Zap,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type ParallaxLandingProps = {
  onExplore?: () => void;
};

const CHESS_ART_SOURCES = {
  topdown: "/images/hero-glass-chess.jpg",
  perspective: "/images/hero-glass-chess-perspective.jpg",
  lowAngle: "/images/hero-glass-chess-low-angle.jpg",
  front: "/images/hero-glass-chess-front.jpg",
} as const;

function BrandArtworkCard({ artSource, preloadArtSource, isFinalBanner, artTransitioning }: {
  artSource: string;
  preloadArtSource: string | null;
  isFinalBanner: boolean;
  artTransitioning: boolean;
}) {
  return (
    <div className={`landing-board-card ${isFinalBanner ? "is-final-banner" : "is-glass-art"}`}>
      <div className="landing-board-topline">
        <div className="landing-board-mark"><Swords size={15} aria-hidden="true" /></div>
        <div>{isFinalBanner
          ? <><span>VISUEL OFFICIEL</span><strong>Cryptum · USDC · Polygon</strong></>
          : <><span>PLATEAU SIGNATURE</span><strong>La stratégie en verre.</strong></>}
        </div>
        <span className="landing-local-badge"><span /> DÉMO</span>
      </div>
      <div className={`landing-art-frame ${isFinalBanner ? "landing-brand-frame" : ""}`}>
        {isFinalBanner ? <Image
          src="/images/cryptum-official-banner.png"
          alt="Bannière Cryptum avec des pièces USDC translucides sur fond noir et blanc et le nom Cryptum au centre"
          width={1376}
          height={768}
          sizes="(max-width: 760px) 86vw, 440px"
          priority
          className="landing-brand-banner"
          style={{ opacity: artTransitioning ? 0.88 : 1 }}
        /> : <Image
          src={artSource}
          alt="Échiquier en verre translucide, aux cases bleu glacé et aux pièces cristallines"
          width={1024}
          height={1024}
          sizes="(max-width: 760px) 86vw, 440px"
          priority
          className="landing-glass-chess-art"
          style={{ opacity: artTransitioning ? 0.88 : 1 }}
        />}
      </div>
      {preloadArtSource && <Image src={preloadArtSource} alt="" aria-hidden="true" width={1024} height={1024} sizes="(max-width: 760px) 86vw, 440px" loading="eager" className="landing-art-prefetch" />}
    </div>
  );
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(start: number, end: number, value: number) {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

export function ParallaxLanding({ onExplore }: ParallaxLandingProps) {
  const sceneRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(media.matches);
    updateMotion();
    media.addEventListener("change", updateMotion);
    return () => media.removeEventListener("change", updateMotion);
  }, []);

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    const stage = stageRef.current;
    const board = boardRef.current;
    const dock = dockRef.current;
    if (!scene || !stage || !board || !dock) return;

    let frame = 0;
    let sceneTop = 0;
    let scrollSpan = 1;
    let dockOffsetX = 0;
    let dockOffsetY = 0;
    let dockScale = 1;
    let dockStaticLeft = 0;
    let dockStaticTop = 0;
    let dockStaticWidth = 0;
    let lastRenderKey = "";
    let lastFactVisibleCount = -1;
    let lastMeasuredArtStep = -1;
    let scrollIdleTimer = 0;
    const factNodes = Array.from(stage.querySelectorAll<HTMLElement>(".landing-dock-facts > span"));
    const setStyle = (element: HTMLElement, property: string, value: string) => {
      if (element.style.getPropertyValue(property) !== value) element.style.setProperty(property, value);
    };
    const px = (value: number) => `${Number(value.toFixed(1))}px`;
    const scalar = (value: number) => Number(value.toFixed(3)).toString();

    const measureLayout = () => {
      const sceneRect = scene.getBoundingClientRect();
      sceneTop = sceneRect.top + window.scrollY;
      scrollSpan = Math.max(1, scene.offsetHeight - window.innerHeight);

      const stageRect = stage.getBoundingClientRect();
      const slotRect = dock.getBoundingClientRect();
      const wasDocked = board.classList.contains("is-reduced-docked");
      const staticProps = ["--dock-static-left", "--dock-static-top", "--dock-static-width"];
      const savedStaticProps = staticProps.map((property) => [property, board.style.getPropertyValue(property)] as const);
      staticProps.forEach((property) => board.style.removeProperty(property));
      if (wasDocked) board.classList.remove("is-reduced-docked");
      const boardStyleTop = window.getComputedStyle(board).top;
      const parsedBoardTop = Number.parseFloat(boardStyleTop);
      const boardTop = boardStyleTop.endsWith("%")
        ? stageRect.height * (parsedBoardTop / 100)
        : Number.isFinite(parsedBoardTop) ? parsedBoardTop : stageRect.height * 0.5;
      const panelShift = Number.parseFloat(window.getComputedStyle(stage).getPropertyValue("--panel-shift")) || 0;
      const boardWidth = board.offsetWidth || 420;
      const boardHeight = board.offsetHeight || 530;
      if (wasDocked) board.classList.add("is-reduced-docked");
      savedStaticProps.forEach(([property, value]) => {
        if (value) board.style.setProperty(property, value);
      });
      const boardLeft = Number.parseFloat(window.getComputedStyle(board).left) || stageRect.width / 2;
      dockOffsetX = slotRect.left + slotRect.width / 2 - (stageRect.left + boardLeft);
      dockOffsetY = slotRect.top + slotRect.height / 2 - (stageRect.top + boardTop) - panelShift;
      dockScale = Math.min(slotRect.width / boardWidth, slotRect.height / boardHeight, 1);
      dockStaticWidth = Math.min(slotRect.width, slotRect.height);
      dockStaticLeft = slotRect.left - stageRect.left - stage.clientLeft + (slotRect.width - dockStaticWidth) / 2;
      dockStaticTop = slotRect.top - stageRect.top - stage.clientTop - panelShift + (slotRect.height - boardHeight * dockStaticWidth / boardWidth) / 2;
    };

    const update = () => {
      frame = 0;
      const nextProgress = clamp01((window.scrollY - sceneTop) / scrollSpan);
      const artStep = reducedMotion ? 0 : nextProgress < 0.18 ? 0 : nextProgress < 0.37 ? 1 : nextProgress < 0.52 ? 2 : nextProgress < 0.68 ? 3 : 4;
      if (artStep !== lastMeasuredArtStep) {
        lastMeasuredArtStep = artStep;
        measureLayout();
      }
      const storyProgress = reducedMotion ? 1 : nextProgress;
      const introOpacity = reducedMotion ? (nextProgress > 0.12 ? 0 : 1) : clamp01(1 - nextProgress / 0.18);
      const panelOpacity = reducedMotion ? (nextProgress > 0.12 ? 1 : 0) : smoothstep(0.9, 0.98, nextProgress);
      const panelShift = reducedMotion ? 0 : (1 - panelOpacity) * 22;
      const storyOpacity = reducedMotion ? 0 : smoothstep(0.14, 0.2, nextProgress) * (1 - smoothstep(0.68, 0.76, nextProgress));
      const rise = smoothstep(0, 0.18, nextProgress);
      const glide = smoothstep(0.18, 0.56, nextProgress);
      const anchor = smoothstep(0.74, 0.93, nextProgress);
      const float = rise * (1 - glide);
      const travel = glide * 0.2 + anchor * 0.8;

      setStyle(stage, "--intro-opacity", scalar(introOpacity));
      setStyle(stage, "--panel-opacity", scalar(panelOpacity));
      setStyle(stage, "--panel-shift", px(panelShift));
      setStyle(stage, "--story-copy-opacity", scalar(storyOpacity));
      const perspectiveDrive = reducedMotion ? 0 : smoothstep(0.18, 0.34, nextProgress) * (1 - smoothstep(0.64, 0.74, nextProgress));
      const perspectiveBlend = smoothstep(0.32, 0.42, nextProgress);
      const frontalBlend = smoothstep(0.48, 0.58, nextProgress);
      const perspectiveTilt = perspectiveDrive * (0.45 + 0.2 * perspectiveBlend + 0.35 * frontalBlend);
      setStyle(stage, "--perspective-rotate-x", `${scalar(perspectiveTilt * 14)}deg`);
      setStyle(stage, "--perspective-rotate-y", `${scalar(perspectiveTilt * -7)}deg`);

      const factVisibleCount = storyProgress >= 0.49 ? 4 : storyProgress >= 0.39 ? 3 : storyProgress >= 0.29 ? 2 : storyProgress >= 0.19 ? 1 : 0;
      if (factVisibleCount !== lastFactVisibleCount) {
        lastFactVisibleCount = factVisibleCount;
        factNodes.forEach((node, index) => {
          setStyle(node, "--fact-opacity", index < factVisibleCount ? "1" : "0");
          setStyle(node, "--fact-shift", "0px");
        });
      }

      const phase = nextProgress < 0.28 ? 0 : nextProgress < 0.39 ? 1 : nextProgress < 0.54 ? 2 : 3;
      const heroHidden = nextProgress > (reducedMotion ? 0.12 : 0.18);
      const storyVisible = storyOpacity >= 0.01;
      const panelVisible = panelOpacity >= 0.05;
      const renderKey = `${reducedMotion}|${heroHidden}|${storyVisible}|${panelVisible}|${phase}|${artStep}`;
      board.classList.toggle("is-final-docked", !reducedMotion && nextProgress >= 0.98);
      board.classList.toggle("is-dock-occupied", !reducedMotion && nextProgress >= 0.93);
      if (renderKey !== lastRenderKey) {
        lastRenderKey = renderKey;
        setProgress(nextProgress);
      }

      if (reducedMotion) {
        board.classList.toggle("is-reduced-docked", nextProgress > 0.12);
        setStyle(board, "--dock-static-left", px(dockStaticLeft));
        setStyle(board, "--dock-static-top", px(dockStaticTop));
        setStyle(board, "--dock-static-width", px(dockStaticWidth));
        return;
      }

      const scaleBeforeAnchor = 1 - 0.025 * glide;
      const scale = scaleBeforeAnchor + (dockScale - scaleBeforeAnchor) * anchor + 0.02 * float;
      const rotation = -1.4 * float + 0.55 * glide * (1 - anchor);
      setStyle(board, "--dock-x", px(dockOffsetX * travel));
      setStyle(board, "--dock-y", px((dockOffsetY + panelShift) * travel - 18 * float));
      setStyle(board, "--dock-scale", scalar(scale));
      setStyle(board, "--dock-rotate", `${Number(rotation.toFixed(2))}deg`);
    };

    const requestUpdate = () => {
      stage.classList.add("is-scrolling");
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = window.setTimeout(() => {
        stage.classList.remove("is-scrolling");
        scrollIdleTimer = 0;
      }, 140);
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const refreshLayout = () => {
      measureLayout();
      requestUpdate();
    };
    const resizeObserver = new ResizeObserver(refreshLayout);
    resizeObserver.observe(board);
    measureLayout();
    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", refreshLayout);
    return () => {
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", refreshLayout);
      resizeObserver.disconnect();
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer);
      stage.classList.remove("is-scrolling");
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [reducedMotion]);

  const panelOpacity = reducedMotion ? (progress > 0.12 ? 1 : 0) : smoothstep(0.9, 0.98, progress);
  const storyOpacity = reducedMotion ? 0 : smoothstep(0.14, 0.2, progress) * (1 - smoothstep(0.68, 0.76, progress));
  const motionPhase = progress < 0.28 ? "DUEL 1V1" : progress < 0.39 ? "MISE ÉGALE" : progress < 0.54 ? "VOTRE RYTHME" : "AVANT LE DERNIER MOUVEMENT";
  const motionCopy = progress < 0.28
    ? "Un duel 1v1, deux joueurs."
    : progress < 0.39
      ? "Même mise de chaque côté."
      : progress < 0.54
      ? "Bullet, Blitz ou Rapide : choisissez votre rythme."
      : "Le visuel prend sa place dans l’arène.";
  const artStep = reducedMotion ? 0 : progress < 0.18 ? 0 : progress < 0.37 ? 1 : progress < 0.52 ? 2 : progress < 0.68 ? 3 : 4;
  const isFinalBanner = artStep === 4;
  const artSource = artStep === 1
    ? CHESS_ART_SOURCES.perspective
    : artStep === 2
      ? CHESS_ART_SOURCES.lowAngle
      : artStep === 3
        ? CHESS_ART_SOURCES.front
        : CHESS_ART_SOURCES.topdown;
  const preloadArtSource = reducedMotion
    ? null
    : progress >= 0.08 && progress < 0.18
      ? CHESS_ART_SOURCES.perspective
      : progress >= 0.27 && progress < 0.37
        ? CHESS_ART_SOURCES.lowAngle
        : progress >= 0.42 && progress < 0.52
          ? CHESS_ART_SOURCES.front
          : null;
  const [artTransitioning, setArtTransitioning] = useState(false);
  const previousArtSource = useRef(`${artSource}|${isFinalBanner}`);
  useEffect(() => {
    const currentArtSource = `${artSource}|${isFinalBanner}`;
    if (previousArtSource.current === currentArtSource) return;
    previousArtSource.current = currentArtSource;
    setArtTransitioning(true);
    const timer = window.setTimeout(() => setArtTransitioning(false), 180);
    return () => window.clearTimeout(timer);
  }, [artSource, isFinalBanner]);

  return (
    <>
      <section ref={sceneRef} className="landing-scene" aria-labelledby="landing-title">
        <div ref={stageRef} className="landing-stage">
          <div className="landing-hero-copy" aria-hidden={progress > (reducedMotion ? 0.12 : 0.18) || undefined} inert={progress > (reducedMotion ? 0.12 : 0.18) || undefined}>
            <div className="landing-kicker"><span className="landing-kicker-dot" /> L’ARÈNE D’ÉCHECS CRYPTUM</div>
            <h1 id="landing-title">Chaque coup<br /><em>a son enjeu.</em></h1>
            <p>Un duel d’échecs en tête-à-tête, une mise identique de chaque côté, et toute la stratégie entre les deux.</p>
            <p className="landing-motion-hint">Faites défiler : le visuel glisse vers l’arène.</p>
            <div className="landing-hero-actions">
              <a className="landing-primary" href="#arena" onClick={onExplore ? (event) => { event.preventDefault(); onExplore(); } : undefined}>Explorer l’arène <ArrowRight size={16} /></a>
              <a className="landing-text-link" href="#duel-flow">Découvrir le duel <ArrowDown size={14} /></a>
            </div>
                <div className="landing-proof-row"><span><ShieldCheck size={14} /> Règles transparentes</span><span><Zap size={14} /> Bullet · Blitz · Rapide</span></div>
          </div>

          <div className="landing-scroll-story" aria-hidden={storyOpacity < 0.01 || undefined} inert={storyOpacity < 0.01 || undefined}>
            <div className="landing-story-phase"><span className="landing-kicker-dot" /> {motionPhase}</div>
            <p>{motionCopy}</p>
          </div>

          <div ref={boardRef} className="landing-board-dock">
            <BrandArtworkCard artSource={artSource} preloadArtSource={preloadArtSource} isFinalBanner={isFinalBanner} artTransitioning={artTransitioning} />
          </div>

          <div className="landing-side-note landing-side-left" aria-hidden="true">
            <span className="landing-side-line" /><span>STRATÉGIE<br />EN TEMPS RÉEL</span>
          </div>
          <div className="landing-side-note landing-side-right" aria-hidden="true">
            <span className="landing-side-number">01</span><span>UN DUEL.<br />DEUX JOUEURS.</span>
          </div>

          <div className="landing-dock-panel" role="region" aria-label="Résumé du format de duel" aria-hidden={panelOpacity < 0.05 || undefined} inert={panelOpacity < 0.05 || undefined}>
            <div className="landing-dock-copy">
              <div className="landing-kicker landing-dock-kicker"><span className="landing-kicker-dot" /> LE FORMAT DU DUEL</div>
              <h2>Une mise<br />de chaque côté.</h2>
              <div className="landing-dock-facts">
                <span><b>1v1</b> · duel en tête-à-tête</span>
                <span><b>Même mise</b> · des deux côtés</span>
                <span><b>Bullet · Blitz · Rapide</b></span>
                <span><b>1,5 %</b> · frais de plateforme prévus</span>
              </div>
              <div className="landing-dock-network"><span className="landing-network-mark">⬡</span> USDC · Polygon</div>
            </div>
            <div ref={dockRef} className="landing-dock-slot" aria-hidden="true">
              <span className="landing-slot-corner landing-slot-tl" /><span className="landing-slot-corner landing-slot-tr" />
              <span className="landing-slot-label">LE DUEL SE JOUE ICI</span>
              <span className="landing-slot-caption">Deux joueurs, même mise.</span>
              <span className="landing-slot-corner landing-slot-bl" /><span className="landing-slot-corner landing-slot-br" />
            </div>
            <div className="landing-dock-safety"><ShieldCheck size={14} /><span>Matchs et transferts réels désactivés jusqu’à l’intégration et l’audit du contrat.</span></div>
          </div>

          <div className="landing-scroll-cue"><span>FAITES DÉFILER POUR VOIR LES RÈGLES</span><span className="landing-scroll-line" /></div>
          <div className="landing-scene-counter"><span>01</span><span className="landing-counter-track"><i /></span><span>03</span></div>
        </div>
      </section>

      <section className="landing-rules" id="duel-flow" aria-labelledby="duel-title">
        <div className="landing-rules-head">
          <div>
            <div className="landing-kicker"><span className="landing-kicker-dot" /> SIMPLE. ÉQUITABLE. LISIBLE.</div>
            <h2 id="duel-title">Un duel clair,<br /><em>du premier coup au pot.</em></h2>
          </div>
          <p>Cryptum est conçu autour d’une règle simple : chacun engage le même montant, et le résultat du match détermine le gagnant.</p>
        </div>

        <div className="landing-allocation-card glass-card">
          <div className="landing-allocation-copy">
            <div className="landing-allocation-icon"><CircleDollarSign size={19} /></div>
            <div className="landing-kicker">RÉPARTITION DU DUEL</div>
            <h3>Deux mises.<br />Un seul pot.</h3>
            <p>Les deux adversaires choisissent la même mise. Le gagnant récupère le pot, après les frais de plateforme.</p>
            <div className="landing-players-row"><span className="landing-player-pill"><span>J1</span> 5 USDC</span><span className="landing-versus">VS</span><span className="landing-player-pill"><span>J2</span> 5 USDC</span></div>
          </div>
          <div className="landing-allocation-math">
            <div className="landing-math-kicker">EXEMPLE DE CALCUL</div>
            <div className="landing-math-row"><span>Pot · 5 + 5 USDC</span><strong>10,00 USDC</strong></div>
            <div className="landing-math-row"><span>Frais de plateforme · 1,5 %</span><strong>−0,15 USDC</strong></div>
            <div className="landing-math-result"><span><Crown size={15} /> Gain net du gagnant</span><strong>9,85 <small>USDC</small></strong></div>
            <div className="landing-network"><span className="landing-network-mark">⬡</span><span><strong>USDC sur Polygon</strong><small>Réseau prévu pour les matchs</small></span><Check size={15} /></div>
          </div>
          <div className="landing-allocation-foot"><ShieldCheck size={15} /><span>Les mises, transferts et matchs en ligne restent désactivés jusqu’à l’intégration et l’audit du contrat.</span></div>
        </div>

        <div className="landing-mode-grid">
          <article className="landing-mode-card glass-card"><div className="landing-mode-icon"><Zap size={18} /></div><div className="landing-kicker">ULTRA-RAPIDE</div><h3>Bullet</h3><p>Des décisions en quelques secondes. Pour les joueurs qui aiment jouer vite.</p><span>1 minute · format prévu</span></article>
          <article className="landing-mode-card glass-card"><div className="landing-mode-icon"><Clock3 size={18} /></div><div className="landing-kicker">RYTHME SOUTENU</div><h3>Blitz</h3><p>Un tempo nerveux où chaque seconde et chaque idée comptent.</p><span>3 minutes · format prévu</span></article>
          <article className="landing-mode-card glass-card"><div className="landing-mode-icon"><Clock3 size={18} /></div><div className="landing-kicker">PLUS DE TEMPS</div><h3>Rapide</h3><p>Une cadence plus posée pour construire son plan et jouer chaque position.</p><span>10 minutes · format prévu</span></article>
        </div>
        <div className="landing-demo-callout glass-card"><div className="landing-demo-copy"><ShieldCheck size={18} /><span><strong>À essayer aujourd’hui</strong><small>Plateau interactif local · aucune mise ni transaction réelle.</small></span></div><button type="button" onClick={onExplore}>Jouer en démo <ArrowRight size={15} /></button></div>
        <div className="landing-rules-footer"><span>CRYPTUM CHESS · PROTOTYPE</span><a href="#arena">Accéder à l’arène <ArrowRight size={14} /></a></div>
      </section>
    </>
  );
}
