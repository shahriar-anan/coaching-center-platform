import type { MessageTree } from "../types";

/** The staff bookstore catalogue, storefront, discounts, stock and reviews. */
const shopCatalogAdmin = {
  common: {
    save: "Save",
    cancel: "Cancel",
    add: "Add",
    edit: "Edit",
    delete: "Delete",
    publish: "Publish",
    hide: "Hide",
    duplicate: "Duplicate",
    moveUp: "Move up",
    moveDown: "Move down",
    saved: "Saved.",
    deleted: "Deleted.",
    loadFailed: "This couldn't be loaded. Try again.",
    retry: "Try again",
    readOnly: "You can view this. Only a Master Admin can change it.",
    waitingForMaster: "Waiting for a Master Admin to show it",
  },
} satisfies MessageTree;

export default shopCatalogAdmin;
