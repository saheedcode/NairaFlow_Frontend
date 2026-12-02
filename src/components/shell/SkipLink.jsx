/** First focusable element on every page. Jumps to the <main> landmark (no id needed on each page). */
export default function SkipLink() {
  function onClick(e) {
    const main = document.querySelector('main')
    if (!main) return
    e.preventDefault()
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
    main.focus()
    main.scrollIntoView?.({ block: 'start' })
  }
  return (
    <a
      href="#main-content"
      onClick={onClick}
      className="fixed left-3 top-3 z-[100] -translate-y-24 rounded-xl bg-white px-4 py-2 text-sm font-bold text-royal-900 shadow-card ring-2 ring-brand-600 transition focus:translate-y-0"
    >
      Skip to main content
    </a>
  )
}
