export function BoardSkeleton() {
  return <div className="board-skeleton" aria-hidden="true">
    <div className="board-skeleton-toolbar" />
    <div className="board-skeleton-grid">
      {[0, 1, 2].map((lane) => <div className="board-skeleton-lane" key={lane}>
        {[0, 1, 2, 3].map((card) => <span key={card} />)}
      </div>)}
    </div>
  </div>;
}
