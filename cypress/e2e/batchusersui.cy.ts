/// <reference types="cypress" />

// The batch actions on the user list (/user): select users with the checkboxes
// or "select all", then "increase grade" or "delete" from the actions menu.
// The endpoints behind them are covered by batchgrade/batchdeleteusers; these
// tests cover the page: what gets selected, what is sent, what is shown after.
describe("User list batch actions (UI)", () => {
  let seedUsers: Record<string, number>;
  let users: Record<string, number>;
  let books: Record<string, number>;

  type GradeUpdate = { id: number; grade: string };

  beforeEach(() => {
    cy.resetAndSeed().then((ids) => {
      seedUsers = ids.userIdByLastName;
    });
    cy.task("seedScenario", "batch").then((ids: any) => {
      users = ids.userIdByLastName;
      books = ids.bookIdByLabel;
    });
    cy.session("user-session", () => {
      cy.login();
    });
    cy.visit("/user");
    cy.get("[data-cy=rental_input_searchuser]").should("be.visible");
  });

  after(() => {
    cy.clearDatabase();
  });

  // Narrow the list to the 8 scenario users (last names start with "Scn").
  const showScenarioUsers = () => {
    searchFor("Scn", 8);
  };

  const searchFor = (text: string, rows: number) => {
    cy.get("[data-cy=rental_input_searchuser]").clear().type(text);
    cy.get("[data-cy^=user_row_]").should("have.length", rows);
  };

  const selectAll = (count: number) => {
    cy.get("[data-cy=user_select_all_button]").click();
    cy.get("[data-cy=user_selected_count]").should("have.text", String(count));
  };

  const selectUser = (lastName: string) =>
    cy.get(`[data-cy=user_checkbox_${users[lastName]}]`).click();

  const deleteSelected = () => {
    cy.get("[data-cy=user_action_delete]").click();
    cy.get("[data-cy=user_delete_confirm]").click();
  };

  const expectGradeInDb = (lastName: string, grade: string | null) =>
    cy.task("verifyUser", users[lastName]).then((user: any) => {
      expect(user.schoolGrade, `grade of ${lastName}`).to.eq(grade);
    });

  describe("selecting", () => {
    it("shows the selection bar with the number of selected users", () => {
      showScenarioUsers();
      cy.get("[data-cy=user_selection_bar]").should("not.exist");

      selectUser("Scnalpha");
      selectUser("Scnbeta");

      cy.get("[data-cy=user_selection_bar]").should("be.visible");
      cy.get("[data-cy=user_selected_count]").should("have.text", "2");
      cy.get(`[data-cy=user_checkbox_${users.Scnalpha}]`).should(
        "have.attr",
        "data-state",
        "checked",
      );
      cy.get(`[data-cy=user_checkbox_${users.Scngamma}]`).should(
        "have.attr",
        "data-state",
        "unchecked",
      );
    });

    it("hides the selection bar again when the last user is unchecked", () => {
      showScenarioUsers();
      selectUser("Scnalpha");
      cy.get("[data-cy=user_selection_bar]").should("be.visible");

      selectUser("Scnalpha");
      cy.get("[data-cy=user_selection_bar]").should("not.exist");
    });

    it("selects every listed user with select-all and clears with deselect", () => {
      cy.get("[data-cy^=user_row_]").then(($rows) => {
        const total = $rows.length;
        cy.get("[data-cy=user_select_all_button]").click();
        cy.get("[data-cy=user_selected_count]").should(
          "have.text",
          String(total),
        );

        cy.get("[data-cy=user_deselect_button]").click();
        cy.get("[data-cy=user_selection_bar]").should("not.exist");
      });
    });

    // See https://github.com/jzakotnik/openlibry/issues/554
    it("select-all with an active search selects only the visible users", () => {
      searchFor("Scnalpha", 1);
      selectAll(1);
    });

    it("select-all respects the grade filter", () => {
      cy.get("[data-cy=user-filter-grade-select]").click();
      cy.get("[data-cy=user-filter-grade-option-4a]").click();
      cy.get("[data-cy^=user_row_]").should("have.length", 2);

      selectAll(2);
    });

    it("select-all respects the overdue filter", () => {
      searchFor("Scn", 8);
      cy.get("[data-cy=user-filter-overdue-toggle]").click();
      // only Scnalpha has a book past its due date
      cy.get("[data-cy^=user_row_]").should("have.length", 1);
      cy.get(`[data-cy=user_row_${users.Scnalpha}]`).should("exist");

      selectAll(1);

      // the others stay unselected when the filter is reset
      cy.get("[data-cy=user-filter-reset-button]").click();
      cy.get("[data-cy^=user_row_]").should("have.length", 8);
      cy.get("[data-cy=user_selected_count]").should("have.text", "1");
    });

    it("select-all covers matches beyond the rows that are drawn", () => {
      // the list draws 50 rows at most
      Cypress._.times(55, (i) => {
        cy.request("POST", "/api/user", {
          firstName: `Nr${i}`,
          lastName: "Manyuser",
          active: true,
        });
      });
      cy.reload();
      searchFor("Manyuser", 50);

      selectAll(55);

      // the rest can be shown, and is already selected
      cy.get("[data-cy=user_show_more_button]").click();
      cy.get("[data-cy^=user_row_]").should("have.length", 55);
      cy.get("[data-cy^=user_checkbox_][data-state=checked]").should(
        "have.length",
        55,
      );
      cy.get("[data-cy=user_show_more_button]").should("not.exist");
    });

    it("says in words what is selected", () => {
      const scope = () => cy.get("[data-cy=user_selection_scope]");

      selectAll(20);
      scope().should("have.text", "alle Nutzer");
      cy.get("[data-cy=user_deselect_button]").click();

      searchFor("Scn", 8);
      selectAll(8);
      scope().should("have.text", "alle Treffer der Suche");

      selectUser("Scnbeta");
      cy.get("[data-cy=user_selected_count]").should("have.text", "7");
      scope().should("have.text", "Teilauswahl");

      cy.get("[data-cy=rental_input_searchuser]").clear();
      cy.get("[data-cy=user_deselect_button]").click();
      cy.get("[data-cy=user-filter-grade-select]").click();
      cy.get("[data-cy=user-filter-grade-option-4a]").click();
      selectAll(2);
      scope().should("have.text", "alle aus Klasse 4a");
    });

    it("drops selected users the search no longer shows", () => {
      searchFor("Scn", 8);
      selectAll(8);

      searchFor("Scnbeta", 1);
      cy.get("[data-cy=user_selected_count]").should("have.text", "1");

      // they stay unselected when the search is cleared again
      cy.get("[data-cy=rental_input_searchuser]").clear();
      cy.get("[data-cy^=user_row_]").should("have.length", 20);
      cy.get("[data-cy=user_selected_count]").should("have.text", "1");

      searchFor("Scnalpha", 1);
      cy.get("[data-cy=user_selection_bar]").should("not.exist");
    });
  });

  // What the batch actions send after select-all. `ids` are the users that may
  // be touched, everybody else must stay as they are.
  describe("batch actions after select-all", () => {
    const situations = [
      {
        name: "without a search",
        select: () => selectAll(20),
        ids: () => Object.values({ ...seedUsers, ...users }),
      },
      {
        name: "with a search",
        select: () => {
          searchFor("Scnalpha", 1);
          selectAll(1);
        },
        ids: () => [users.Scnalpha],
      },
      {
        name: "when the search changes after selecting",
        select: () => {
          searchFor("Scn", 8);
          selectAll(8);
          searchFor("Scnbeta", 1);
        },
        ids: () => [users.Scnbeta],
      },
    ];

    situations.forEach(({ name, select, ids }) => {
      it(`deletes only the listed users ${name}`, () => {
        cy.intercept("DELETE", "/api/batch/user").as("batchDelete");
        select();

        deleteSelected();

        cy.wait("@batchDelete").then(({ request, response }) => {
          expect(response?.statusCode).to.eq(200);
          expect(request.body).to.have.members(ids());
        });
        cy.then(() => {
          Object.values({ ...seedUsers, ...users }).forEach((id) => {
            cy.task("verifyUser", id).should(
              ids().includes(id) ? "be.null" : "not.be.null",
            );
          });
        });
      });

      it(`increases the grade of only the listed users ${name}`, () => {
        cy.intercept("POST", "/api/batch/grade").as("batchGrade");
        select();

        cy.get("[data-cy=user_action_increase_grade]").click();

        cy.wait("@batchGrade").then(({ request, response }) => {
          expect(response?.statusCode).to.eq(200);
          // users without a numeric grade are never sent
          const numeric = ids().filter(
            (id) => id !== users.Scnsquirrel && id !== users.Scnnograde,
          );
          expect(
            (request.body as GradeUpdate[]).map((u) => u.id),
          ).to.have.members(numeric);
        });
        cy.then(() => {
          expectGradeInDb(
            "Scnalpha",
            ids().includes(users.Scnalpha) ? "4a" : "3a",
          );
          expectGradeInDb(
            "Scnbeta",
            ids().includes(users.Scnbeta) ? "4b" : "3b",
          );
        });
      });
    });
  });

  describe("increasing the grade", () => {
    it("sends and shows the next grade for the selected users only", () => {
      cy.intercept("POST", "/api/batch/grade").as("batchGrade");
      showScenarioUsers();
      selectUser("Scnalpha");
      selectUser("Scnbeta");

      cy.get("[data-cy=user_action_increase_grade]").click();

      cy.wait("@batchGrade").then(({ request, response }) => {
        expect(response?.statusCode).to.eq(200);
        const sent = [...(request.body as GradeUpdate[])].sort(
          (a, b) => a.id - b.id,
        );
        expect(sent).to.deep.equal(
          [
            { id: users.Scnalpha, grade: "4a" },
            { id: users.Scnbeta, grade: "4b" },
          ].sort((a, b) => a.id - b.id),
        );
      });

      cy.get(`[data-cy=user_grade_${users.Scnalpha}]`).should("contain", "4a");
      cy.get(`[data-cy=user_grade_${users.Scnbeta}]`).should("contain", "4b");
      cy.get("[data-cy=user_selection_bar]").should("not.exist");

      expectGradeInDb("Scnalpha", "4a");
      expectGradeInDb("Scnbeta", "4b");
      expectGradeInDb("Scngamma", "4a"); // not selected, unchanged
    });

    it("increases only the first number of a grade", () => {
      cy.intercept("POST", "/api/batch/grade").as("batchGrade");
      showScenarioUsers();
      selectUser("Scndotted");

      cy.get("[data-cy=user_action_increase_grade]").click();

      cy.wait("@batchGrade")
        .its("request.body")
        .should("deep.equal", [{ id: users.Scndotted, grade: "2.1" }]);
      expectGradeInDb("Scndotted", "2.1");
    });

    it("leaves users without a numeric grade alone", () => {
      cy.intercept("POST", "/api/batch/grade").as("batchGrade");
      showScenarioUsers();
      selectUser("Scnsquirrel");
      selectUser("Scnnograde");

      cy.get("[data-cy=user_action_increase_grade]").click();

      cy.wait("@batchGrade").its("request.body").should("deep.equal", []);
      expectGradeInDb("Scnsquirrel", "Eichhörnchen");
      expectGradeInDb("Scnnograde", null);
    });
  });

  describe("deleting", () => {
    it("asks before it deletes, with the number of users", () => {
      cy.intercept("DELETE", "/api/batch/user").as("batchDelete");
      showScenarioUsers();
      selectUser("Scnalpha");

      cy.get("[data-cy=user_action_delete]").click();
      cy.get("[data-cy=user_delete_confirm]").should("contain", "1 Nutzer");
      cy.get("[data-cy=user_delete_cancel]").click();

      cy.get("[data-cy=user_delete_confirm]").should("not.exist");
      cy.get("@batchDelete.all").should("have.length", 0);
      cy.task("verifyUser", users.Scnalpha).should("not.be.null");
    });

    it("deletes the selected users after confirming", () => {
      cy.intercept("DELETE", "/api/batch/user").as("batchDelete");
      showScenarioUsers();
      selectUser("Scnalpha");
      selectUser("Scnbeta");

      deleteSelected();

      cy.wait("@batchDelete").then(({ request, response }) => {
        expect(response?.statusCode).to.eq(200);
        expect([...(request.body as number[])].sort()).to.deep.equal(
          [users.Scnalpha, users.Scnbeta].sort(),
        );
      });

      cy.get(`[data-cy=user_row_${users.Scnalpha}]`).should("not.exist");
      cy.get(`[data-cy=user_row_${users.Scnbeta}]`).should("not.exist");
      cy.get(`[data-cy=user_row_${users.Scngamma}]`).should("exist");

      cy.task("verifyUser", users.Scnalpha).should("be.null");
      cy.task("verifyUser", users.Scnbeta).should("be.null");
      cy.task("verifyUser", users.Scngamma).should("not.be.null");
    });

    it("keeps the books of deleted users, marked as lost", () => {
      cy.intercept("DELETE", "/api/batch/user").as("batchDelete");
      showScenarioUsers();
      selectUser("Scnalpha");

      deleteSelected();
      cy.wait("@batchDelete").its("response.statusCode").should("eq", 200);

      [books.alphaBook1, books.alphaBook2].forEach((id) => {
        cy.task("verifyBook", id).then((book: any) => {
          expect(book, `book ${id} must survive`).to.not.be.null;
          expect(book.rentalStatus).to.eq("lost");
          expect(book.userId).to.be.null;
        });
      });
    });
  });
});
