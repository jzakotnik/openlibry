/// <reference types="cypress" />
export {};

// Temporary diagnostic, not for merging.
describe("debug template select", () => {
  before(() => cy.resetAndSeed());

  [0, 3000].forEach((wait) => {
    it(`dump after ${wait}ms`, () => {
      const log: string[] = [];
      cy.login();
      cy.visit("/reports/labels/print");
      cy.wait(wait);
      cy.document().then((doc) => {
        const name = (t: EventTarget | null) => {
          const el = t as Element;
          return `${el.tagName}[${el.getAttribute?.("data-cy") ?? el.getAttribute?.("role") ?? ""}]`;
        };
        ["pointerdown", "pointermove", "pointerup", "click"].forEach((type) =>
          doc.addEventListener(
            type,
            (e) => {
              const p = e as PointerEvent;
              log.push(`${type} ${name(e.target)} ${p.pointerType} ${p.pageX},${p.pageY}`);
            },
            true,
          ),
        );
      });
      cy.get("[data-cy=template-selector]").click();
      cy.contains("[role=option]", "Standard Buchetikett").click();
      cy.wait(1500);
      cy.document().then((doc) => {
        const state = ["template", "sheet"].map((n) => {
          const el = doc.querySelector(`[data-cy=${n}-selector]`)!;
          return `${n}: expanded=${el.getAttribute("aria-expanded")} text=${el.textContent}`;
        });
        const open = doc.querySelectorAll("[role=listbox]").length;
        throw new Error(`\n${state.join("\n")}\nlistboxes=${open}\n${log.join("\n")}`);
      });
    });
  });
});
