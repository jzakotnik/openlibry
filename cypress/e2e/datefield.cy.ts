/// <reference types="cypress" />

// Two regressions of the date fields on the book edit page.
describe("Date fields on the book edit page", () => {
  let books: Record<string, number>;

  const dueDateInput = () =>
    cy.get("[data-cy=book_dueDate_datepicker] input[type=date]");

  // cy.type() rejects years such as 0002, which the browser does report
  // while someone types a year. So set the value the way the browser does.
  const enterDueDate = (value: string) =>
    dueDateInput().then(($input) => {
      const input = $input[0] as HTMLInputElement;
      const view = input.ownerDocument.defaultView as any;
      Object.getOwnPropertyDescriptor(
        view.HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, value);
      input.dispatchEvent(new view.Event("input", { bubbles: true }));
    });

  // Navigate inside the app: right after cy.visit() the server-rendered page
  // may not be hydrated yet, and React would miss the input.
  const openBook = (id: number) => {
    cy.visit("/");
    cy.navigateToBookEdit(String(id));
    cy.url().should("include", `/book/${id}`);
  };

  const save = () => {
    cy.intercept("PUT", "/api/book/*").as("saveBook");
    cy.get("[data-cy=save-book-button]").click();
    cy.wait("@saveBook").its("response.statusCode").should("eq", 200);
  };

  beforeEach(() => {
    cy.resetAndSeed();
    cy.task("seedScenario", "batch").then((ids: any) => {
      books = ids.bookIdByLabel;
    });
    cy.session("user-session", () => {
      cy.login();
    });
  });

  after(() => {
    cy.clearDatabase();
  });

  it("saving an available book does not invent a due date", () => {
    cy.then(() => openBook(books.freeBook));
    dueDateInput().should("have.value", "");
    save();
    cy.then(() => cy.task("verifyBook", books.freeBook)).then((book: any) => {
      expect(book.dueDate).to.be.null;
    });
  });

  it("keeps a half-typed year as it is", () => {
    cy.then(() => openBook(books.alphaBook1));
    // while "2027" is typed, the input reports the year 0002 first
    enterDueDate("0002-12-25");
    dueDateInput().should("have.value", "0002-12-25");
    enterDueDate("2027-12-25");
    dueDateInput().should("have.value", "2027-12-25");
    save();
    cy.then(() => cy.task("verifyBook", books.alphaBook1)).then((book: any) => {
      expect(new Date(book.dueDate).toISOString()).to.eq(
        "2027-12-25T00:00:00.000Z",
      );
    });
  });
});
