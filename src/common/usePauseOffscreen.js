"use client";
import { useEffect } from "react";

// Pauses every CSS animation inside `ref` while it's off screen, so looping decoration
// (the orbit, the marquee) costs nothing when nobody can see it.
export default function usePauseOffscreen(ref) {
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const observer = new IntersectionObserver(([entry]) => element.toggleAttribute("data-offscreen", !entry.isIntersecting), {
            rootMargin: "100px 0px",
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [ref]);
}
