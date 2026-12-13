import type { MessageTree } from "../types";

/** The staff bookstore catalogue, storefront, discounts, stock and reviews. */
const shopCatalogAdmin = {
  common: {
    save: "সংরক্ষণ করুন",
    cancel: "বাতিল",
    add: "যোগ করুন",
    edit: "সম্পাদনা করুন",
    delete: "মুছুন",
    publish: "প্রকাশ করুন",
    hide: "লুকান",
    duplicate: "কপি করুন",
    moveUp: "ওপরে সরান",
    moveDown: "নিচে সরান",
    saved: "সংরক্ষণ হয়েছে।",
    deleted: "মুছে ফেলা হয়েছে।",
    loadFailed: "এটি লোড করা যায়নি। আবার চেষ্টা করুন।",
    retry: "আবার চেষ্টা করুন",
    readOnly: "আপনি এটি দেখতে পারেন। বদলাতে মাস্টার অ্যাডমিন লাগবে।",
    waitingForMaster: "মাস্টার অ্যাডমিনের প্রকাশের অপেক্ষায়",
  },
} satisfies MessageTree;

export default shopCatalogAdmin;
