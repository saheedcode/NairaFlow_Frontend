export default function Flag({ className = 'h-3.5 w-5' }) {
  return (
    <svg viewBox="0 0 3 2" className={`${className} rounded-[2px]`} aria-hidden="true">
      <rect width="3" height="2" fill="#fff" />
      <rect width="1" height="2" fill="#008751" />
      <rect x="2" width="1" height="2" fill="#008751" />
    </svg>
  )
}
