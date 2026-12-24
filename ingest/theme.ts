/** An Open Images class: its machine identifier and display name. */
export interface LabelClass {
  readonly id: string;
  readonly name: string;
}

/** A theme tier matches a photo that has a positive label from every group. */
export interface ThemeTier {
  readonly name: string;
  readonly requiresOneOfEach: readonly (readonly LabelClass[])[];
}

const streetFoodAndVendors: readonly LabelClass[] = [
  { id: "/m/05xnqg", name: "Street food" },
  { id: "/m/055_j_", name: "Hawker" },
  { id: "/m/03ctrlg", name: "Vendor" },
  { id: "/m/04s_6n", name: "Food truck" },
];

const marketsAndStreets: readonly LabelClass[] = [
  { id: "/m/09y4pm", name: "Market" },
  { id: "/m/02jp1h", name: "Marketplace" },
  { id: "/m/02prwx", name: "Bazaar" },
  { id: "/m/01c8br", name: "Street" },
];

const preparedFood: readonly LabelClass[] = [
  { id: "/m/02q08p0", name: "Dish" },
  { id: "/m/01ykh", name: "Cuisine" },
  { id: "/m/01_bhs", name: "Fast food" },
  { id: "/m/01ww8y", name: "Snack" },
  { id: "/m/0bp3f6m", name: "Fried food" },
  { id: "/m/0h55b", name: "Junk food" },
  { id: "/m/0krfg", name: "Meal" },
  { id: "/m/01mtb", name: "Cooking" },
];

const streetDishesAndOpenCooking: readonly LabelClass[] = [
  { id: "/m/01crps", name: "Satay" },
  { id: "/m/023kc8", name: "Yakitori" },
  { id: "/m/022n8y", name: "Kebab" },
  { id: "/m/01kfp5", name: "Skewer" },
  { id: "/m/03ht_b", name: "Bánh mì" },
  { id: "/m/07crc", name: "Taco" },
  { id: "/m/01b9xk", name: "Hot dog" },
  { id: "/m/01_8f5", name: "Churro" },
  { id: "/m/0dxlf", name: "Grilling" },
  { id: "/m/0983v", name: "Barbecue" },
  { id: "/m/0dxjn", name: "Deep frying" },
];

const streetStyleDishes: readonly LabelClass[] = [
  { id: "/m/02cv5l", name: "Dumpling" },
  { id: "/m/02y17j", name: "Pho" },
  { id: "/m/0mfnf", name: "Noodle" },
  { id: "/m/09gms", name: "Ramen" },
  { id: "/m/02jwtj", name: "Fried rice" },
  { id: "/m/084rd", name: "Wok" },
  { id: "/m/01r1z5", name: "Asian food" },
  { id: "/m/01xw9", name: "Chinese food" },
  { id: "/m/07hxn", name: "Thai food" },
  { id: "/m/07_19", name: "Vietnamese food" },
  { id: "/m/051zk", name: "Mexican food" },
  { id: "/m/01h5q0", name: "Indian cuisine" },
];

const fastFood: readonly LabelClass[] = [
  { id: "/m/01_bhs", name: "Fast food" },
  { id: "/m/0h55b", name: "Junk food" },
  { id: "/m/01w53b", name: "Take-out food" },
  { id: "/m/02y6n", name: "French fries" },
  { id: "/m/0cdn1", name: "Hamburger" },
];

/** Street-food tiers, strongest first; a photo takes the first tier it matches. */
export const themeTiers: readonly ThemeTier[] = [
  {
    name: "Street food and vendors",
    requiresOneOfEach: [streetFoodAndVendors],
  },
  {
    name: "Prepared food at a market or on a street",
    requiresOneOfEach: [marketsAndStreets, preparedFood],
  },
  {
    name: "Classic street dishes and open cooking",
    requiresOneOfEach: [streetDishesAndOpenCooking],
  },
  {
    name: "Street-style dishes",
    requiresOneOfEach: [streetStyleDishes],
  },
  {
    name: "Fast food",
    requiresOneOfEach: [fastFood],
  },
];

/** A positive label from any of these classes removes a photo from the gallery. */
export const excludedClasses: readonly LabelClass[] = [
  { id: "/m/0dzct", name: "Human face" },
  { id: "/m/01dv4h", name: "Portrait" },
  { id: "/m/0sgh53y", name: "Selfie" },
  { id: "/m/0ytgt", name: "Child" },
  { id: "/m/0jnvp", name: "Baby" },
  { id: "/m/01bgsw", name: "Toddler" },
  { id: "/m/05r655", name: "Girl" },
  { id: "/m/01bl7v", name: "Boy" },
  { id: "/m/09hyx", name: "Lingerie" },
  { id: "/m/01gmv2", name: "Brassiere" },
  { id: "/m/09j1x", name: "Undergarment" },
  { id: "/m/01gkx_", name: "Swimwear" },
  { id: "/m/01g8j", name: "Bikini" },
  { id: "/m/0db6d", name: "Kiss" },
  { id: "/m/019jw", name: "Blood" },
  { id: "/m/02kh4w", name: "Injury" },
  { id: "/m/0ct1vm", name: "Death" },
  { id: "/m/083kb", name: "Weapon" },
  { id: "/m/032rk", name: "Gun" },
  { id: "/m/034qg", name: "Firearm" },
  { id: "/m/0gxl3", name: "Handgun" },
  { id: "/m/06c54", name: "Rifle" },
  { id: "/m/02kjb_", name: "Drug" },
  { id: "/m/054yc0", name: "Cannabis" },
  { id: "/m/02vxs3q", name: "Smoking" },
  { id: "/m/09k76", name: "Cigarette" },
  { id: "/m/07ly_", name: "Tobacco" },
  { id: "/m/01nd_n", name: "Protest" },
];

/** The only licence a selected photo may carry. */
export const ccBy20 = {
  name: "CC BY 2.0",
  url: "https://creativecommons.org/licenses/by/2.0/",
} as const;

/** Every class the theme and the exclusions name, for checking against the dataset's class list. */
export const namedClasses: readonly LabelClass[] = [
  ...themeTiers.flatMap((tier) => tier.requiresOneOfEach.flat()),
  ...excludedClasses,
];
