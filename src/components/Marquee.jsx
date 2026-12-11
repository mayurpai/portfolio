"use client";
import usePauseOffscreen from "@/common/usePauseOffscreen";
import styles from "@/styles/components/Marquee.module.scss";
import { useRef } from "react";


const TECH = [
    "React.js",
    "Next.js",
    "Python",
    "FastAPI",
    "Kubernetes",
    "AWS",
    "Generative AI",
    "RAG",
    "Java",
    "Spring Boot",
    "Go",
    "Docker",
    "Redis",
    "PostgreSQL",
];

const MOTTO = [
    "No finish line",
    "Just builds",
    "Bending systems to my will",
    "Teaching fuels my passion",
    "Cranking the tech magic to eleven",
];

// Pure CSS motion: the graphics chip slides the track on its own, with no per-frame JavaScript.
function Band({ items, className }) {
    return (
        <div className={`${styles.band} ${className}`}>
            <div className={styles.track}>
                {[0, 1, 2, 3].map((copy) => (
                    <div className={styles.group} key={copy}>
                        {items.map((item) => (
                            <span className={styles.item} key={item}>
                                {item}
                                <span className={styles.star}>✦</span>
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function Marquee() {
    const ref = useRef(null);
    usePauseOffscreen(ref);

    return (
        <section ref={ref} className={styles.marquee} aria-hidden="true">
            <Band items={TECH} className={styles.band_primary} />
            <Band items={MOTTO} className={styles.band_outline} />
        </section>
    );
}
