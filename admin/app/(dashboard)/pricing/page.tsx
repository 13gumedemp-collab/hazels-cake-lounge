import { PRICE_GROUPS, type PriceItem } from "@/lib/priceGuide";

const money = (price: string) => price.replace(/(\d)(?=(\d{3})+$)/g, "$1\u00a0");

// One line per item. Anything sold in several sizes shows them side by side.
function PriceList({ title, note, items }: { title: string; note?: string; items: PriceItem[] }) {
  const names = [...new Set(items.map((entry) => entry.item))];
  return (
    <section className="surface-card price-list">
      <h2>{title}</h2>
      {note && <p className="price-list__note">{note}</p>}
      <div className="price-list__rows">
        {names.map((name) => {
          const sizes = items.filter((entry) => entry.item === name);
          if (sizes.length === 1) return (
            <div key={name} className="price-list__row">
              <span><strong>{name}</strong><small>{sizes[0].size}</small></span>
              <b>{money(sizes[0].price)}</b>
            </div>
          );
          return (
            <div key={name} className="price-list__row price-list__row--sizes">
              <strong>{name}</strong>
              <dl>{sizes.map((entry) => <div key={entry.size}><dt>{entry.size}</dt><dd>{money(entry.price)}</dd></div>)}</dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const NOTES: Record<string, string> = {
  "Everyday cakes": "Plain cakes. Custom cakes have no set price: ask what they want, then quote.",
  "Biscuits and baked treats": "Assorted is a mix of the other flavours.",
};

export default function PricingPage() {
  return (
    <div className="admin-page max-w-7xl mx-auto">
      <div className="page-heading">
        <h1>Price Guide</h1>
        <p className="text-creamSoft mt-2">Clients can pay in full, or pay a 50% deposit first and the other 50% afterwards.</p>
      </div>
      <div className="pricing-grid mt-6">
        {PRICE_GROUPS.map((group) => <PriceList key={group.title} title={group.title} note={NOTES[group.title]} items={group.items} />)}
      </div>
    </div>
  );
}
