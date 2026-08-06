"use client";

import { Copy, Trash2, X } from "lucide-react";

import type { BulletItem, CardsPage, DeckPage, TwoColumnPage } from "@/domain/deck-document";
import type { Asset } from "@/domain/entities";
import { changePageTemplate, type PageTemplate } from "@/features/deck-editor/page-operations";

type PropertyPanelProps = {
  page: DeckPage;
  pageNumber: number;
  pageCount: number;
  canEdit: boolean;
  mobileOpen?: boolean;
  assets: Asset[];
  onChange: (page: DeckPage) => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onMobileClose?: () => void;
};

const templates: Array<{ value: PageTemplate; label: string }> = [
  { value: "cover", label: "Cover" },
  { value: "section", label: "Section" },
  { value: "bullets", label: "Bullets" },
  { value: "two-column", label: "Two column" },
  { value: "cards", label: "Cards" },
  { value: "quote", label: "Quote" },
  { value: "image-focus", label: "Image focus" },
  { value: "closing", label: "Closing" },
];

function optional(value: string): string | undefined {
  return value.trim() ? value : undefined;
}

function Field({
  label,
  value,
  onChange,
  required = false,
  type = "text",
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: "text" | "url";
}) {
  return (
    <label className="editor-property-field">
      <span>{label}</span>
      <input
        type={type}
        required={required}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  required = false,
  rows = 3,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  required?: boolean;
  rows?: number;
}) {
  return (
    <label className="editor-property-field">
      <span>{label}</span>
      <textarea
        required={required}
        rows={rows}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function AssetField({
  label,
  value,
  assets,
  onChange,
  required = false,
}: {
  label: string;
  value?: string;
  assets: Asset[];
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const selectedIsUnavailable = value && !assets.some((asset) => asset.id === value);
  return (
    <label className="editor-property-field">
      <span>{label}</span>
      <select
        required={required}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{required ? "Select an asset" : "No asset"}</option>
        {selectedIsUnavailable ? <option value={value}>{value} · unavailable</option> : null}
        {assets.map((asset) => (
          <option key={asset.id} value={asset.id}>
            {asset.fileName}
          </option>
        ))}
      </select>
    </label>
  );
}

function BulletItemsEditor({
  items,
  onChange,
  maximum = 12,
}: {
  items: BulletItem[];
  onChange: (items: BulletItem[]) => void;
  maximum?: number;
}) {
  return (
    <fieldset className="editor-repeat-field">
      <legend>Items</legend>
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: schema items do not have stable identifiers
        <div className="editor-repeat-item" key={index}>
          <div className="editor-repeat-heading">
            <span>Item {index + 1}</span>
            <button
              type="button"
              disabled={items.length <= 1}
              onClick={() => onChange(items.filter((_candidate, itemIndex) => itemIndex !== index))}
            >
              Remove
            </button>
          </div>
          <Field
            label="Text"
            required
            value={item.text}
            onChange={(text) =>
              onChange(
                items.map((candidate, itemIndex) =>
                  itemIndex === index ? { ...candidate, text } : candidate,
                ),
              )
            }
          />
          <TextAreaField
            label="Detail"
            value={item.detail}
            onChange={(detail) =>
              onChange(
                items.map((candidate, itemIndex) =>
                  itemIndex === index ? { ...candidate, detail: optional(detail) } : candidate,
                ),
              )
            }
          />
        </div>
      ))}
      <button
        className="editor-add-field"
        type="button"
        disabled={items.length >= maximum}
        onClick={() => onChange([...items, { text: "New point" }])}
      >
        Add item
      </button>
    </fieldset>
  );
}

function ColumnEditor({
  label,
  column,
  onChange,
}: {
  label: string;
  column: TwoColumnPage["left"];
  onChange: (column: TwoColumnPage["left"]) => void;
}) {
  return (
    <fieldset className="editor-repeat-field">
      <legend>{label}</legend>
      <Field
        label="Heading"
        value={column.heading}
        onChange={(heading) => onChange({ ...column, heading: optional(heading) })}
      />
      <TextAreaField
        label="Body"
        value={column.body}
        onChange={(body) => onChange({ ...column, body: optional(body) })}
      />
      {column.items ? (
        <>
          <BulletItemsEditor
            items={column.items}
            maximum={8}
            onChange={(items) => onChange({ ...column, items })}
          />
          <button
            className="editor-remove-list"
            type="button"
            onClick={() => onChange({ ...column, items: undefined })}
          >
            Remove item list
          </button>
        </>
      ) : (
        <button
          className="editor-add-field"
          type="button"
          onClick={() => onChange({ ...column, items: [{ text: "New point" }] })}
        >
          Add item list
        </button>
      )}
    </fieldset>
  );
}

function CardsEditor({
  cards,
  assets,
  onChange,
}: {
  cards: CardsPage["cards"];
  assets: Asset[];
  onChange: (cards: CardsPage["cards"]) => void;
}) {
  return (
    <fieldset className="editor-repeat-field">
      <legend>Cards</legend>
      {cards.map((card, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: schema cards do not have stable identifiers
        <div className="editor-repeat-item" key={index}>
          <div className="editor-repeat-heading">
            <span>Card {index + 1}</span>
            <button
              type="button"
              disabled={cards.length <= 1}
              onClick={() => onChange(cards.filter((_candidate, cardIndex) => cardIndex !== index))}
            >
              Remove
            </button>
          </div>
          <Field
            label="Title"
            required
            value={card.title}
            onChange={(title) =>
              onChange(
                cards.map((candidate, cardIndex) =>
                  cardIndex === index ? { ...candidate, title } : candidate,
                ),
              )
            }
          />
          <Field
            label="Label"
            value={card.label}
            onChange={(label) =>
              onChange(
                cards.map((candidate, cardIndex) =>
                  cardIndex === index ? { ...candidate, label: optional(label) } : candidate,
                ),
              )
            }
          />
          <TextAreaField
            label="Body"
            value={card.body}
            onChange={(body) =>
              onChange(
                cards.map((candidate, cardIndex) =>
                  cardIndex === index ? { ...candidate, body: optional(body) } : candidate,
                ),
              )
            }
          />
          <AssetField
            label="Artwork"
            value={card.assetId}
            assets={assets}
            onChange={(assetId) =>
              onChange(
                cards.map((candidate, cardIndex) =>
                  cardIndex === index ? { ...candidate, assetId: optional(assetId) } : candidate,
                ),
              )
            }
          />
        </div>
      ))}
      <button
        className="editor-add-field"
        type="button"
        disabled={cards.length >= 8}
        onClick={() => onChange([...cards, { title: "New card" }])}
      >
        Add card
      </button>
    </fieldset>
  );
}

function CommonTitleFields({
  page,
  onChange,
}: {
  page: Extract<DeckPage, { title?: string }>;
  onChange: (page: DeckPage) => void;
}) {
  if (!("title" in page)) {
    return null;
  }
  return (
    <>
      <Field
        label="Title"
        required={page.template !== "image-focus"}
        value={page.title}
        onChange={(title) =>
          onChange({
            ...page,
            title: page.template === "image-focus" ? optional(title) : title,
          } as DeckPage)
        }
      />
      {"subtitle" in page ? (
        <TextAreaField
          label="Subtitle"
          value={page.subtitle}
          onChange={(subtitle) => onChange({ ...page, subtitle: optional(subtitle) } as DeckPage)}
        />
      ) : null}
    </>
  );
}

function TemplateFields({
  page,
  assets,
  onChange,
}: {
  page: DeckPage;
  assets: Asset[];
  onChange: (page: DeckPage) => void;
}) {
  switch (page.template) {
    case "cover":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <Field
            label="Eyebrow"
            value={page.eyebrow}
            onChange={(eyebrow) => onChange({ ...page, eyebrow: optional(eyebrow) })}
          />
          <Field
            label="Presenter"
            value={page.presenter}
            onChange={(presenter) => onChange({ ...page, presenter: optional(presenter) })}
          />
          <AssetField
            label="Background artwork"
            value={page.backgroundAssetId}
            assets={assets}
            onChange={(backgroundAssetId) =>
              onChange({ ...page, backgroundAssetId: optional(backgroundAssetId) })
            }
          />
        </>
      );
    case "section":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <Field
            label="Section label"
            value={page.label}
            onChange={(label) => onChange({ ...page, label: optional(label) })}
          />
        </>
      );
    case "bullets":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <BulletItemsEditor
            items={page.items}
            onChange={(items) => onChange({ ...page, items })}
          />
        </>
      );
    case "two-column":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <ColumnEditor
            label="Left column"
            column={page.left}
            onChange={(left) => onChange({ ...page, left })}
          />
          <ColumnEditor
            label="Right column"
            column={page.right}
            onChange={(right) => onChange({ ...page, right })}
          />
        </>
      );
    case "cards":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <CardsEditor
            cards={page.cards}
            assets={assets}
            onChange={(cards) => onChange({ ...page, cards })}
          />
        </>
      );
    case "quote":
      return (
        <>
          <TextAreaField
            label="Quote"
            required
            rows={5}
            value={page.quote}
            onChange={(quote) => onChange({ ...page, quote })}
          />
          <Field
            label="Attribution"
            value={page.attribution}
            onChange={(attribution) => onChange({ ...page, attribution: optional(attribution) })}
          />
          <Field
            label="Role"
            value={page.role}
            onChange={(role) => onChange({ ...page, role: optional(role) })}
          />
        </>
      );
    case "image-focus":
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <AssetField
            label="Artwork"
            required
            value={page.assetId}
            assets={assets}
            onChange={(assetId) => onChange({ ...page, assetId })}
          />
          <TextAreaField
            label="Alternative text"
            required
            value={page.alt}
            onChange={(alt) => onChange({ ...page, alt })}
          />
          <TextAreaField
            label="Caption"
            value={page.caption}
            onChange={(caption) => onChange({ ...page, caption: optional(caption) })}
          />
          <label className="editor-property-field">
            <span>Image fit</span>
            <select
              value={page.fit}
              onChange={(event) =>
                onChange({ ...page, fit: event.target.value as "cover" | "contain" })
              }
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </select>
          </label>
        </>
      );
    case "closing": {
      const callToAction = page.callToAction;
      return (
        <>
          <CommonTitleFields page={page} onChange={onChange} />
          <Field
            label="Call to action"
            value={page.callToAction?.label}
            onChange={(label) =>
              onChange({
                ...page,
                callToAction: optional(label) ? { label, url: page.callToAction?.url } : undefined,
              })
            }
          />
          {callToAction ? (
            <Field
              label="Call to action URL"
              type="url"
              value={callToAction.url}
              onChange={(url) =>
                onChange({
                  ...page,
                  callToAction: { ...callToAction, url: optional(url) },
                })
              }
            />
          ) : null}
          <Field
            label="Contact"
            value={page.contact}
            onChange={(contact) => onChange({ ...page, contact: optional(contact) })}
          />
        </>
      );
    }
  }
}

export function PropertyPanel({
  page,
  pageNumber,
  pageCount,
  canEdit,
  mobileOpen = false,
  assets,
  onChange,
  onDuplicate,
  onDelete,
  onMobileClose,
}: PropertyPanelProps) {
  const className = `editor-property-panel${mobileOpen ? " is-mobile-open" : ""}`;
  const mobileCloseButton = onMobileClose ? (
    <button
      className="editor-mobile-properties-close"
      type="button"
      aria-label="Close slide properties"
      onClick={onMobileClose}
    >
      <X aria-hidden="true" />
    </button>
  ) : null;

  if (!canEdit) {
    return (
      <aside
        id="slide-properties-panel"
        className={`${className} viewer-property-panel`}
        aria-label="Slide details"
      >
        <header>
          <div>
            <span>Slide details</span>
            <strong>
              {String(pageNumber).padStart(2, "0")} / {String(pageCount).padStart(2, "0")}
            </strong>
          </div>
          <div className="editor-property-header-actions">
            <span className="viewer-badge">View only</span>
            {mobileCloseButton}
          </div>
        </header>
        <dl>
          <div>
            <dt>Template</dt>
            <dd>{templates.find((template) => template.value === page.template)?.label}</dd>
          </div>
          <div>
            <dt>Speaker notes</dt>
            <dd>{page.notes || "No speaker notes."}</dd>
          </div>
        </dl>
      </aside>
    );
  }

  return (
    <aside id="slide-properties-panel" className={className} aria-label="Slide properties">
      <header>
        <div>
          <span>Properties</span>
          <strong>
            {String(pageNumber).padStart(2, "0")} / {String(pageCount).padStart(2, "0")}
          </strong>
        </div>
        <div className="editor-page-actions">
          {onDuplicate ? (
            <button type="button" onClick={onDuplicate} aria-label="Duplicate current slide">
              <Copy aria-hidden="true" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              disabled={pageCount <= 1}
              onClick={onDelete}
              aria-label="Delete current slide"
            >
              <Trash2 aria-hidden="true" />
            </button>
          ) : null}
          {mobileCloseButton}
        </div>
      </header>
      <div className="editor-property-scroll">
        <label className="editor-property-field">
          <span>Template</span>
          <select
            value={page.template}
            onChange={(event) =>
              onChange(changePageTemplate(page, event.target.value as PageTemplate))
            }
          >
            {templates.map((template) => (
              <option key={template.value} value={template.value}>
                {template.label}
              </option>
            ))}
          </select>
        </label>
        <TemplateFields page={page} assets={assets} onChange={onChange} />
        <div className="editor-notes-section">
          <TextAreaField
            label="Speaker notes"
            rows={7}
            value={page.notes}
            onChange={(notes) => onChange({ ...page, notes })}
          />
          <p>Speaker notes stay with this slide and are not shown in presentation mode.</p>
        </div>
      </div>
    </aside>
  );
}
