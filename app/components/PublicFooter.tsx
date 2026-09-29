export function PublicFooter() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted-soft justify-center pb-6">
      <a href="https://leadreev.com/terms" target="_blank" rel="noreferrer" className="hover:text-muted">Terms</a>
      <span>·</span>
      <a href="https://leadreev.com/privacy" target="_blank" rel="noreferrer" className="hover:text-muted">Privacy</a>
      <span>·</span>
      <a href="https://leadreev.com/refund" target="_blank" rel="noreferrer" className="hover:text-muted">Refunds</a>
    </div>
  );
}
