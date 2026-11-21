import Image from "next/image";
import Link from "next/link";
import styles from "./not-found.module.css";

const boardSquares = Array.from({ length: 25 }, (_, index) => ({
  index,
  light: (Math.floor(index / 5) + index % 5) % 2 === 0,
}));

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.glowTop} aria-hidden="true" />
      <div className={styles.glowBottom} aria-hidden="true" />

      <div className={styles.frame}>
        <header className={styles.header}>
          <Link className={styles.brand} href="/" aria-label="Cryptum Chess — accueil">
            <span className={styles.brandMark}>
              <Image src="/brand/cryptum-mark.png" alt="" width={38} height={34} priority />
            </span>
            <span className={styles.brandName}>CRYPTUM <span>CHESS</span></span>
          </Link>
          <span className={styles.status}><i aria-hidden="true" /> ARÈNE EN LIGNE</span>
        </header>

        <section className={styles.card} aria-labelledby="not-found-title">
          <div className={styles.copy}>
            <div className={styles.eyebrow}><span aria-hidden="true" /> HORS DU PLATEAU <span className={styles.eyebrowCode}>ERREUR 404</span></div>
            <p className={styles.code} aria-hidden="true">404</p>
            <h1 id="not-found-title">Cette case n’existe pas.</h1>
            <p className={styles.description}>La page que tu cherches n’est pas sur l’échiquier.</p>
            <nav className={styles.actions} aria-label="Navigation de la page introuvable">
              <Link className={styles.primaryAction} href="/">
                <span>Retour à l’accueil</span>
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M10 5l5 5-5 5" /></svg>
              </Link>
              <Link className={styles.secondaryAction} href="/#arena">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5h13v10h-13zM3.5 9h13M7 5.5v10m6-10v10" /></svg>
                <span>Voir l’arène</span>
              </Link>
            </nav>
            <p className={styles.hint}><kbd>Tab</kbd> pour parcourir les liens <span aria-hidden="true">·</span> <kbd>Entrée</kbd> pour choisir</p>
          </div>

          <div className={styles.visual} aria-hidden="true">
            <div className={styles.visualLabel}><span>COUP INVALIDE</span><span className={styles.pulse} /></div>
            <div className={styles.board}>
              {boardSquares.map(({ index, light }) => (
                <div key={index} className={`${styles.square} ${light ? styles.light : styles.dark} ${index === 12 ? styles.errorSquare : ""} ${index === 6 ? styles.lastMove : ""}`}>
                  {index === 12 && <span className={styles.knight}>♞</span>}
                  {index === 18 && <span className={styles.question}>?</span>}
                </div>
              ))}
            </div>
            <div className={styles.coordRow}><span>A</span><span>B</span><span>C</span><span>D</span><span>E</span></div>
            <div className={styles.visualFoot}><span className={styles.footDot} /> POSITION INTROUVABLE <span>·</span> RETOURNEZ AU JEU</div>
          </div>
        </section>

        <footer className={styles.footer}>
          <span>© 2026 Cryptum Chess</span>
          <span className={styles.footerRight}><span className={styles.shield} aria-hidden="true">◇</span> Votre prochaine partie vous attend.</span>
        </footer>
      </div>
    </main>
  );
}
