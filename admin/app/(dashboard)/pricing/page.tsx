import Icon from "@/components/Icon";
import { PRICE_GROUPS, type PriceItem } from "@/lib/priceGuide";

const MEMORY_GROUPS = [
  { price: "R70", note: "Plain and buttermilk rusks", accent: "soft" },
  { price: "R90", note: "All bran and raisin rusks", accent: "soft" },
  { price: "R250", note: "Butter biscuits, choc chip biscuits and 5 L scones", accent: "gold" },
  { price: "R300", note: "5 L assorted biscuits, ginger biscuits and jam tarts", accent: "gold" },
];

function PriceList({ title, items }: { title: string; items: PriceItem[] }) {
  return (
    <section className="surface-card price-list">
      <h2>{title}</h2>
      <div className="price-list__rows">
        {items.map((entry) => (
          <div key={`${entry.item}-${entry.size}`} className="price-list__row">
            <span><strong>{entry.item}</strong><small>{entry.size}</small></span>
            <b>{entry.price}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function PricingPage() {
  return (
    <div className="admin-page max-w-7xl mx-auto">
      <div className="page-heading">
        <p className="eyebrow">Private business reference</p>
        <h1>Price Guide</h1>
        <p className="text-creamSoft mt-2">A quick price prompt for orders and customer conversations. These prices are only visible in the Command Centre.</p>
      </div>

      <section className="surface-card pricing-memory mt-6">
        <div className="pricing-memory__intro">
          <div className="pricing-memory__icon"><Icon name="tag" className="w-5 h-5" /></div>
          <div>
            <p className="eyebrow">Memory key</p>
            <h2>Remember the repeated prices</h2>
            <p>Start here when you are quoting a familiar baked item. The full reference below keeps every size clear.</p>
          </div>
        </div>
        <div className="pricing-memory__groups">
          {MEMORY_GROUPS.map((group) => (
            <article key={group.price} className={`pricing-memory__group pricing-memory__group--${group.accent}`}>
              <strong>{group.price}</strong>
              <p>{group.note}</p>
            </article>
          ))}
        </div>
        <p className="pricing-memory__note"><b>Two easy extras:</b> single-flavour biscuits are R125 per 500 g, assorted biscuits are R180 per 1 kg, and 10 L scones are R480.</p>
      </section>

      <div className="pricing-grid mt-4">
        {PRICE_GROUPS.map((group) => <PriceList key={group.title} title={group.title} items={group.items} />)}
      </div>
    </div>
  );
}
