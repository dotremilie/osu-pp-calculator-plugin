function LoadingIndicator({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="inline-flex items-center justify-center">
      <span aria-hidden="true" className="loading-ring" />
    </span>
  )
}

export default LoadingIndicator
