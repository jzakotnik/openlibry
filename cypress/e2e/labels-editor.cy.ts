/// <reference types="cypress" />

export {};

function selectByTrigger(triggerSelector: string, optionText: string) {
  cy.get(triggerSelector).click();
  cy.contains("[role=option]", optionText).should("be.visible");
  // Radix swallows the first pointerup after opening if the pointer stayed
  // within 10px of the trigger. Cypress hits that when the option covers the
  // trigger, so use up that pointerup before clicking the option.
  cy.get("body").trigger("pointerup", { force: true });
  cy.contains("[role=option]", optionText).click();
  cy.get(triggerSelector).should("have.attr", "aria-expanded", "false");
}

describe("Label Template Editor", () => {
  const TEMPLATE_FILE =
    "database/custom/labels/templates/cypress-editor-test.json";

  before(() => {
    cy.resetAndSeed();
  });

  after(() => {
    cy.task("deleteFile", TEMPLATE_FILE);
    cy.clearDatabase();
  });

  beforeEach(() => {
    cy.session("user-session", () => {
      cy.login();
    });
    cy.visit("/reports/labels/editor");

    cy.document().then((doc) => {
      const style = doc.createElement("style");
      style.id = "cypress-disable-animations";
      style.innerHTML =
        "*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }";
      doc.head.appendChild(style);
    });
  });

  it("should display all editor controls on load", () => {
    cy.get("[data-cy=template-selector]").should("be.visible");
    cy.get("[data-cy=new-template-button]").should("be.visible");
    cy.get("[data-cy=template-name-input]").should("be.visible");
    cy.get("[data-cy=sheet-selector]").should("be.visible");
    cy.get("[data-cy=spine-width-slider]").should("be.visible");
    cy.get("[data-cy=save-template-button]").should("be.visible");
    cy.get("[data-cy=field-content-spine]").should("be.visible");
    cy.get("[data-cy=field-content-horizontal1]").should("be.visible");
    cy.get("[data-cy=field-content-horizontal2]").should("be.visible");
    cy.get("[data-cy=field-content-horizontal3]").should("be.visible");
  });

  it("should load the default template via dropdown", () => {
    selectByTrigger("[data-cy=template-selector]", "Standard Buchetikett");
    cy.get("[data-cy=template-name-input]").should("have.value", "Standard Buchetikett");
  });

  it("loads a saved template even when a new draft has the same name", () => {
    const alpha = {
      id: "alpha",
      name: "Alpha",
      sheetConfigId: "synthetic",
      spineWidthPercent: 32,
      padding: 0,
      fields: {
        spine: { content: "barcode", fontSizeMax: 0, align: "center" },
        horizontal1: {
          content: "school",
          fontSizeMax: 13,
          align: "right",
          maxLength: 15,
        },
        horizontal2: { content: "subtitle", fontSizeMax: 12, align: "center" },
        horizontal3: { content: "none", fontSizeMax: 10, align: "left" },
      },
    };
    const beta = {
      ...alpha,
      id: "beta",
      name: "Beta",
      fields: {
        ...alpha.fields,
        horizontal1: { content: "author", fontSizeMax: 8, align: "left" },
      },
    };
    cy.intercept("GET", "/api/labels/templates", { body: [alpha, beta] }).as(
      "templates",
    );
    cy.intercept("POST", "/api/labels/generate", { statusCode: 204 });
    cy.reload();
    cy.wait("@templates");

    cy.get("[data-cy=template-name-input]").type("Alpha");
    const selector = "[data-cy=template-selector]";
    cy.get(selector).should("not.contain", "Alpha");
    selectByTrigger(selector, "Alpha");
    cy.get("[data-cy=field-content-spine]").should("contain", "Barcode");
    cy.get("[data-cy=field-content-horizontal1]").should("contain", "Schulname");
    cy.get("[data-cy=field-fontsize-horizontal1]").should("have.value", "13");
    cy.get("[data-cy=field-maxlength-horizontal1]").should("have.value", "15");
    cy.get("[data-cy=field-content-horizontal2]").should("contain", "Untertitel");
    cy.get("[data-cy=field-content-horizontal3]").should("contain", "Leer");

    cy.get("[data-cy=template-name-input]").clear().type("Beta");
    cy.get(selector).should("contain", "Alpha");
    selectByTrigger(selector, "Beta");
    cy.get("[data-cy=field-content-horizontal1]").should("contain", "Autor");
    cy.get("[data-cy=field-maxlength-horizontal1]").should("have.value", "");
    cy.get("[data-cy=new-template-button]").click();
    cy.get("[data-cy=field-content-spine]").should("contain", "Buchnummer");
    cy.get("[data-cy=field-content-horizontal1]").should("contain", "Titel");
  });

  it("should load a template via deep link query param", () => {
    cy.visit("/reports/labels/editor?template=default");
    cy.get("[data-cy=template-name-input]", { timeout: 5000 }).should(
      "have.value",
      "Standard Buchetikett",
    );
  });

  it("should reset form when clicking Neu", () => {
    selectByTrigger("[data-cy=template-selector]", "Standard Buchetikett");
    cy.get("[data-cy=template-name-input]").should("have.value", "Standard Buchetikett");
    cy.get("[data-cy=new-template-button]").click();
    cy.get("[data-cy=template-name-input]").should("have.value", "");
  });

  it("should allow changing field content via dropdown", () => {
    selectByTrigger("[data-cy=field-content-horizontal1]", "Schulname");
    cy.get("[data-cy=field-content-horizontal1]").should("contain", "Schulname");
  });

  it("should offer all content types in the dropdown", () => {
    cy.get("[data-cy=field-content-horizontal1]").click();

    const expectedOptions = [
      "Titel", "Untertitel", "Autor", "Buchnummer",
      "Schulname", "Themen (max. 3)", "Barcode", "Leer",
    ];
    expectedOptions.forEach((option) => {
      cy.contains("[role=option]", option).should("exist");
    });

    cy.get("body").type("{esc}");
  });

  it("should disable font size input when barcode is selected", () => {
    selectByTrigger("[data-cy=field-content-horizontal3]", "Barcode");
    cy.get("[data-cy=field-fontsize-horizontal3]").should("be.disabled");
  });

  it("should enable font size input for text fields", () => {
    selectByTrigger("[data-cy=field-content-horizontal1]", "Titel");
    cy.get("[data-cy=field-fontsize-horizontal1]").should("not.be.disabled");
  });

  it("should allow changing font size", () => {
    cy.get("[data-cy=field-fontsize-horizontal1]").click().type("{selectAll}14");
    cy.get("[data-cy=field-fontsize-horizontal1]").should("have.value", "14");
  });

  it("should allow changing alignment", () => {
    selectByTrigger("[data-cy=template-selector]", "Standard Buchetikett");
    cy.get("[data-cy=field-align-horizontal2]")
      .find("button")
      .eq(1)
      .click({ force: true });
    cy.contains("Ungespeicherte Änderungen").should("be.visible");
  });

  it("should display the current spine width percentage", () => {
    cy.get("[data-cy=spine-width-slider]").parent().parent().should("contain", "%");
  });

  it("should render PDF preview after selecting a sheet", () => {
    cy.intercept("POST", "/api/labels/generate").as("previewGenerate");
    selectByTrigger("[data-cy=sheet-selector]", "Zweckform 3474");
    cy.wait("@previewGenerate", { timeout: 10000 }).then((interception) => {
      expect(interception.response?.statusCode).to.eq(200);
      expect(interception.request.body).to.have.property("template");
    });
    cy.get("[data-cy=label-preview-iframe]", { timeout: 5000 }).should("exist");
  });

  it("should send inline template matching editor state in preview", () => {
    cy.intercept("POST", "/api/labels/generate").as("previewGenerate");
    selectByTrigger("[data-cy=sheet-selector]", "Zweckform 3474");
    selectByTrigger("[data-cy=field-content-horizontal1]", "Autor");
    cy.wait("@previewGenerate", { timeout: 10000 }).then((interception) => {
      const template = interception.request.body.template;
      expect(template.fields.horizontal1.content).to.eq("author");
    });
  });

  it("should save a new template and show success", () => {
    cy.intercept("POST", "/api/labels/templates").as("saveTemplate");
    cy.get("[data-cy=template-name-input]").click().type("{selectAll}Cypress Editor Test");
    selectByTrigger("[data-cy=sheet-selector]", "Zweckform 3474");
    selectByTrigger("[data-cy=field-content-spine]", "Buchnummer");
    selectByTrigger("[data-cy=field-content-horizontal1]", "Titel");
    selectByTrigger("[data-cy=field-content-horizontal2]", "Autor");
    selectByTrigger("[data-cy=field-content-horizontal3]", "Barcode");
    cy.get("[data-cy=save-template-button]").click();
    cy.wait("@saveTemplate", { timeout: 10000 }).then((interception) => {
      expect(interception.response?.statusCode).to.eq(200);
    });
    cy.get("[data-cy=save-success]").should("be.visible");
  });

  it("should show saved template in the dropdown after saving", () => {
    selectByTrigger("[data-cy=template-selector]", "Cypress Editor Test");
    cy.get("[data-cy=template-name-input]").should("have.value", "Cypress Editor Test");
  });

  it("should show error when saving without a name", () => {
    selectByTrigger("[data-cy=sheet-selector]", "Zweckform 3474");
    cy.get("[data-cy=template-name-input]").invoke("val", "").trigger("input");
    cy.get("[data-cy=save-template-button]").should("be.disabled");
  });

  it("should show dirty indicator after changes", () => {
    selectByTrigger("[data-cy=template-selector]", "Standard Buchetikett");
    cy.get("[data-cy=template-name-input]").click().type("{selectAll}Geändert");
    cy.contains("Ungespeicherte Änderungen").should("be.visible");
  });

  it("should navigate back to reports", () => {
    cy.get("[data-cy=back-to-reports]").click();
    cy.url().should("include", "/reports");
    cy.url().should("not.include", "/labels");
  });
});
