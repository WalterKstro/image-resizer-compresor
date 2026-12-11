# 03 — Profiles drawer

**What to build:** Move Profile management off the main screen into a right PrimeVue `Drawer` opened from the header "Profiles" button. Main screen keeps only selection (chips, ticket 02).

**Blocked by:** 01.

**Status:** ready-for-agent

## Acceptance criteria

- [ ] Drawer lists Profiles with their badges; each has Edit, Duplicate and Delete.
- [ ] Create/edit form (`ProfileForm`/`ProfileFields`) lives inside the drawer; Name is focused on open.
- [ ] Delete confirm names the Profile; Delete is the emphasized action, Cancel secondary.
- [ ] Duplicate creates "<name> copy" and opens it for editing.
- [ ] The delete-mark checkboxes in the old selector are gone; one control per Profile on the main screen.
- [ ] A newly created Profile is selected automatically (existing behaviour).

## Comments
