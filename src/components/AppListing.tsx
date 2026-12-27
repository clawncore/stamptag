import { PLANS } from "@/lib/plans";
import { supportEmail } from "@/lib/support";
import { ListingGallery } from "./ListingGallery";

const PLAN_ORDER = ["free", "pro", "plus"] as const;

export function AppListing() {
  const email = supportEmail();

  return (
    <div className="listing-shell">
      <header className="listing-header">
        <a href="/" className="listing-brand">
          <img src="/stamptag-icon.png" alt="" width={32} height={32} />
          StampTag
        </a>
        <a className="listing-install listing-install-small" href="/connect">
          Install
        </a>
      </header>

      <main>
        <section className="listing-hero">
          <aside className="listing-aside">
            <img className="listing-icon" src="/stamptag-icon.png" alt="" width={72} height={72} />
            <h1>StampTag: Barcode & Price Tags</h1>
            <p className="listing-kicker">Print barcode and price-tag labels from your Shopify catalog.</p>

            <dl className="listing-facts">
              <div>
                <dt>Pricing</dt>
                <dd>Free to install</dd>
              </div>
              <div>
                <dt>Plans</dt>
                <dd>Free, Pro $9/month, Plus $19/month</dd>
              </div>
              <div>
                <dt>Developer</dt>
                <dd>StampTag</dd>
              </div>
              <div>
                <dt>Works with</dt>
                <dd>Shopify stores</dd>
              </div>
            </dl>

            <a className="listing-install" href="/connect">
              Install
            </a>
            <p className="listing-install-note">Install opens StampTag so you can connect your Shopify store.</p>
          </aside>

          <ListingGallery />
        </section>

        <section className="listing-section">
          <h2>Print shelf labels, price tags, and barcodes from Shopify</h2>
          <p>
            StampTag turns a Shopify catalog, purchase order, inventory transfer, or CSV file into printable barcode and
            price-tag labels. Quantities start at 0, so a print job only includes the variants you choose.
          </p>
          <ul className="listing-bullets">
            <li>Search products by title, SKU, or barcode, or load quantities from a purchase order or transfer.</li>
            <li>Generate missing CODE128, EAN-13, or UPC-A barcodes without overwriting barcodes already on a variant.</li>
            <li>Print Avery sheets, DYMO and Zebra thermal rolls, and start from the first unused sticker on a partial sheet.</li>
            <li>Download a print-ready PDF, or open it and print at 100% scale.</li>
          </ul>
          <p className="listing-meta">Languages: English</p>
        </section>

        <section className="listing-section" id="pricing">
          <h2>Pricing</h2>
          <p>Choose the plan that fits how many labels you print. Paid plans are billed through Shopify.</p>
          <div className="listing-plans">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id];
              return (
                <article key={plan.id} className="listing-plan">
                  <h3>{plan.name}</h3>
                  <p className="listing-plan-price">{plan.id === "free" ? "Free to install" : plan.priceLabel.replace("/mo", " / month")}</p>
                  <ul>
                    {plan.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
          <p className="listing-meta">All charges are billed in USD. Recurring charges are billed every 30 days through Shopify.</p>
        </section>

        <section className="listing-section">
          <h2>Reviews</h2>
          <p>No reviews yet. StampTag is a new app.</p>
        </section>

        <section className="listing-section listing-support">
          <div>
            <h2>Support</h2>
            <p>
              App support is provided by StampTag. Email <a href={`mailto:${email}`}>{email}</a>.
            </p>
            <h3>Resources</h3>
            <p className="listing-links">
              <a href="/privacy">Privacy policy</a>
              <a href="/help">How to Use</a>
              <a href="/terms">Terms of Service</a>
            </p>
          </div>
          <div>
            <h3>Developer</h3>
            <p>StampTag</p>
            <h3>Data access</h3>
            <p>This app needs access to the following data to print labels for your store. See the privacy policy for details.</p>
            <ul>
              <li>View and edit products, including barcodes on variants.</li>
              <li>View inventory and locations.</li>
              <li>View inventory purchase orders and transfers.</li>
            </ul>
            <p>StampTag does not request customer or order data.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
