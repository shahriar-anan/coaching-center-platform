/**
 * Every message namespace, registered once here so no workstream edits this
 * file. Keys are `namespace.key`. The legacy catalog (old admin pages) sits
 * underneath; a namespace key with the same path wins.
 */
import type { MessageTree } from "./types";

import bnLegacy from "./bn/legacy";
import bnCommon from "./bn/common";
import bnAuth from "./bn/auth";
import bnAccount from "./bn/account";
import bnNotices from "./bn/notices";
import bnLegal from "./bn/legal";
import bnCatalog from "./bn/catalog";
import bnPurchase from "./bn/purchase";
import bnHome from "./bn/home";
import bnLanding from "./bn/landing";
import bnSitting from "./bn/sitting";
import bnResult from "./bn/result";
import bnPrepTracks from "./bn/prepTracks";
import bnReviews from "./bn/reviews";
import bnAnnouncements from "./bn/announcements";
import bnStaffCatalog from "./bn/staffCatalog";
import bnStaffPeople from "./bn/staffPeople";
import bnStaffOps from "./bn/staffOps";
import bnStaffMarking from "./bn/staffMarking";
import bnStaffResults from "./bn/staffResults";
import bnStaffAdmin from "./bn/staffAdmin";
import bnStaffExams from "./bn/staffExams";
import bnStaffReviews from "./bn/staffReviews";
import bnStaffNotifications from "./bn/staffNotifications";
import bnStaffPay from "./bn/staffPay";
import bnPayoutAccounts from "./bn/payoutAccounts";
import bnStaffPayOverview from "./bn/staffPayOverview";
import bnAdmission from "./bn/admission";
import bnStaffOffline from "./bn/staffOffline";
import bnMyAdmission from "./bn/myAdmission";
import bnBatchPay from "./bn/batchPay";
import bnFinance from "./bn/finance";
import bnPaymentRecords from "./bn/paymentRecords";
import bnPublicAdmission from "./bn/publicAdmission";
import bnBlog from "./bn/blog";
import bnMaterials from "./bn/materials";
import bnShopCommon from "./bn/shopCommon";
import bnShopErrors from "./bn/shopErrors";
import bnShopStore from "./bn/shopStore";
import bnShopBuy from "./bn/shopBuy";
import bnShopAdmin from "./bn/shopAdmin";
import bnShopCatalogAdmin from "./bn/shopCatalogAdmin";
import bnShopOffline from "./bn/shopOffline";
import bnStaffAttention from "./bn/staffAttention";
import bnShopSlips from "./bn/shopSlips";
import bnShopStock from "./bn/shopStock";
import bnShopReturns from "./bn/shopReturns";
import bnShopActivity from "./bn/shopActivity";
import bnStaffOfflineResults from "./bn/staffOfflineResults";
import bnCourses from "./bn/courses";
import bnAccounting from "./bn/accounting";
import bnSuccessStories from "./bn/successStories";

import enLegacy from "./en/legacy";
import enCommon from "./en/common";
import enAuth from "./en/auth";
import enAccount from "./en/account";
import enNotices from "./en/notices";
import enLegal from "./en/legal";
import enCatalog from "./en/catalog";
import enPurchase from "./en/purchase";
import enHome from "./en/home";
import enLanding from "./en/landing";
import enSitting from "./en/sitting";
import enResult from "./en/result";
import enPrepTracks from "./en/prepTracks";
import enReviews from "./en/reviews";
import enAnnouncements from "./en/announcements";
import enStaffCatalog from "./en/staffCatalog";
import enStaffPeople from "./en/staffPeople";
import enStaffOps from "./en/staffOps";
import enStaffMarking from "./en/staffMarking";
import enStaffResults from "./en/staffResults";
import enStaffAdmin from "./en/staffAdmin";
import enStaffExams from "./en/staffExams";
import enStaffReviews from "./en/staffReviews";
import enStaffNotifications from "./en/staffNotifications";
import enStaffPay from "./en/staffPay";
import enPayoutAccounts from "./en/payoutAccounts";
import enStaffPayOverview from "./en/staffPayOverview";
import enAdmission from "./en/admission";
import enStaffOffline from "./en/staffOffline";
import enMyAdmission from "./en/myAdmission";
import enBatchPay from "./en/batchPay";
import enFinance from "./en/finance";
import enPaymentRecords from "./en/paymentRecords";
import enPublicAdmission from "./en/publicAdmission";
import enBlog from "./en/blog";
import enMaterials from "./en/materials";
import enShopCommon from "./en/shopCommon";
import enShopErrors from "./en/shopErrors";
import enShopStore from "./en/shopStore";
import enShopBuy from "./en/shopBuy";
import enShopAdmin from "./en/shopAdmin";
import enShopCatalogAdmin from "./en/shopCatalogAdmin";
import enShopOffline from "./en/shopOffline";
import enStaffAttention from "./en/staffAttention";
import enShopSlips from "./en/shopSlips";
import enShopStock from "./en/shopStock";
import enShopReturns from "./en/shopReturns";
import enShopActivity from "./en/shopActivity";
import enStaffOfflineResults from "./en/staffOfflineResults";
import enCourses from "./en/courses";
import enAccounting from "./en/accounting";
import enSuccessStories from "./en/successStories";

export type { MessageTree };

function merge(base: MessageTree, over: MessageTree): MessageTree {
  const out: MessageTree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] =
      typeof value === "object" && typeof current === "object"
        ? merge(current, value)
        : value;
  }
  return out;
}

export const bn: MessageTree = merge(bnLegacy as MessageTree, {
  common: bnCommon,
  auth: bnAuth,
  account: bnAccount,
  notices: bnNotices,
  legal: bnLegal,
  catalog: bnCatalog,
  purchase: bnPurchase,
  home: bnHome,
  landing: bnLanding,
  sitting: bnSitting,
  result: bnResult,
  prepTracks: bnPrepTracks,
  reviews: bnReviews,
  announcements: bnAnnouncements,
  staffCatalog: bnStaffCatalog,
  staffPeople: bnStaffPeople,
  staffOps: bnStaffOps,
  staffMarking: bnStaffMarking,
  staffResults: bnStaffResults,
  staffAdmin: bnStaffAdmin,
  staffExams: bnStaffExams,
  staffReviews: bnStaffReviews,
  staffNotifications: bnStaffNotifications,
  staffPay: bnStaffPay,
  payoutAccounts: bnPayoutAccounts,
  staffPayOverview: bnStaffPayOverview,
  admission: bnAdmission,
  myAdmission: bnMyAdmission,
  staffOffline: bnStaffOffline,
  batchPay: bnBatchPay,
  finance: bnFinance,
  paymentRecords: bnPaymentRecords,
  publicAdmission: bnPublicAdmission,
  blog: bnBlog,
  materials: bnMaterials,
  shopCommon: bnShopCommon,
  shopErrors: bnShopErrors,
  shopStore: bnShopStore,
  shopBuy: bnShopBuy,
  shopAdmin: bnShopAdmin,
  shopCatalogAdmin: bnShopCatalogAdmin,
  shopOffline: bnShopOffline,
  staffAttention: bnStaffAttention,
  shopSlips: bnShopSlips,
  shopStock: bnShopStock,
  shopReturns: bnShopReturns,
  shopActivity: bnShopActivity,
  staffOfflineResults: bnStaffOfflineResults,
  courses: bnCourses,
  accounting: bnAccounting,
  successStories: bnSuccessStories,
});

export const en: MessageTree = merge(enLegacy as MessageTree, {
  common: enCommon,
  auth: enAuth,
  account: enAccount,
  notices: enNotices,
  legal: enLegal,
  catalog: enCatalog,
  purchase: enPurchase,
  home: enHome,
  landing: enLanding,
  sitting: enSitting,
  result: enResult,
  prepTracks: enPrepTracks,
  reviews: enReviews,
  announcements: enAnnouncements,
  staffCatalog: enStaffCatalog,
  staffPeople: enStaffPeople,
  staffOps: enStaffOps,
  staffMarking: enStaffMarking,
  staffResults: enStaffResults,
  staffAdmin: enStaffAdmin,
  staffExams: enStaffExams,
  staffReviews: enStaffReviews,
  staffNotifications: enStaffNotifications,
  staffPay: enStaffPay,
  payoutAccounts: enPayoutAccounts,
  staffPayOverview: enStaffPayOverview,
  admission: enAdmission,
  myAdmission: enMyAdmission,
  staffOffline: enStaffOffline,
  batchPay: enBatchPay,
  finance: enFinance,
  paymentRecords: enPaymentRecords,
  publicAdmission: enPublicAdmission,
  blog: enBlog,
  materials: enMaterials,
  shopCommon: enShopCommon,
  shopErrors: enShopErrors,
  shopStore: enShopStore,
  shopBuy: enShopBuy,
  shopAdmin: enShopAdmin,
  shopCatalogAdmin: enShopCatalogAdmin,
  shopOffline: enShopOffline,
  staffAttention: enStaffAttention,
  shopSlips: enShopSlips,
  shopStock: enShopStock,
  shopReturns: enShopReturns,
  shopActivity: enShopActivity,
  staffOfflineResults: enStaffOfflineResults,
  courses: enCourses,
  accounting: enAccounting,
  successStories: enSuccessStories,
});

export const catalogs = { bn, en };
