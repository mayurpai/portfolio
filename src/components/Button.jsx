import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import styles from "../styles/components/Button.module.scss";

export default function Button({ buttonName, icon, href, onClick, cursor, className = "" }) {
    const content = (
        <>
            <span className={styles.fill} aria-hidden="true" />
            {icon && <FontAwesomeIcon icon={icon} className={styles.icon} fixedWidth />}
            <span className={styles.label} data-text={buttonName}>
                <span>{buttonName}</span>
            </span>
        </>
    );

    // A plain anchor: `href` points at files or other sites (the resume), which next/link would try to prefetch as a route.
    if (href) {
        return (
            <a href={href} target="_blank" rel="noopener noreferrer" className={`${styles.button} ${className}`} data-cursor={cursor} aria-label={buttonName}>
                {content}
            </a>
        );
    }

    return (
        <button type="button" className={`${styles.button} ${className}`} onClick={onClick} data-cursor={cursor}>
            {content}
        </button>
    );
}
