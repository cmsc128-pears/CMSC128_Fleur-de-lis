const EMPTY_MESSAGES = {
  your: "You haven't made any designs yet.",
  liked: "Designs you like will show up here.",
};
const DEFAULT_EMPTY_MESSAGE = "No designs yet.";

// onOpen(design): optional. when given, each tile is a button that opens that design
function DesignGrid({ designs, type, onOpen }) {
  // covers undefined, null and an empty array
  if (!designs || designs.length === 0) {
    return (
      <p className="profile__empty">
        {EMPTY_MESSAGES[type] ?? DEFAULT_EMPTY_MESSAGE}
      </p>
    );
  }

  return (
    <section className="design-grid">
      {designs.map((design) => {
        const image = design.imageUrl && (
          <img src={design.imageUrl} alt={onOpen ? "" : design.name ?? ""} loading="lazy" />
        );
        return onOpen ? (
          <button
            key={design.id}
            type="button"
            className="design-grid__item design-grid__item--button"
            aria-label={`Open ${design.name ?? "design"}`}
            onClick={() => onOpen(design)}
          >
            {image}
          </button>
        ) : (
          <div key={design.id} className="design-grid__item">
            {image}
          </div>
        );
      })}
    </section>
  );
}

export default DesignGrid;