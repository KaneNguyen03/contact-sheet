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

/** The plain food labels: every tier asks for one, so no tier brings in a photo without food. */
export const foodLabels: readonly LabelClass[] = [
  { id: "/m/02wbm", name: "Food" },
  { id: "/m/02q08p0", name: "Dish" },
  { id: "/m/01ykh", name: "Cuisine" },
  { id: "/m/0krfg", name: "Meal" },
  { id: "/m/01_bhs", name: "Fast food" },
  { id: "/m/01ww8y", name: "Snack" },
  { id: "/m/04scj", name: "Meat" },
  { id: "/m/0p57p", name: "Recipe" },
  { id: "/m/07xgrh", name: "Ingredient" },
  { id: "/m/022tld", name: "Staple food" },
  { id: "/m/036qh8", name: "Produce" },
  { id: "/m/05xnqg", name: "Street food" },
];

/**
 * Street-food tiers, strongest first; a photo takes the first tier it
 * matches. Every tier also needs a food label, so that a class such as
 * Grilling or Food truck never brings in a photo with no food in it.
 */
export const themeTiers: readonly ThemeTier[] = [
  {
    name: "Street food and vendors",
    requiresOneOfEach: [streetFoodAndVendors, foodLabels],
  },
  {
    name: "Prepared food at a market or on a street",
    requiresOneOfEach: [marketsAndStreets, preparedFood, foodLabels],
  },
  {
    name: "Classic street dishes and open cooking",
    requiresOneOfEach: [streetDishesAndOpenCooking, foodLabels],
  },
  {
    name: "Street-style dishes",
    requiresOneOfEach: [streetStyleDishes, foodLabels],
  },
  {
    name: "Fast food",
    requiresOneOfEach: [fastFood, foodLabels],
  },
];

/** A positive label from any of these classes removes a photo from the gallery. */
export const excludedClasses: readonly LabelClass[] = [
  { id: "/m/0dzct", name: "Human face" },
  { id: "/m/01dv4h", name: "Portrait" },
  { id: "/m/0sgh53y", name: "Selfie" },
  { id: "/m/019nj4", name: "Smile" },
  { id: "/m/03q69", name: "Human hair" },
  { id: "/m/0k0pj", name: "Human nose" },
  { id: "/m/014sv8", name: "Human eye" },
  { id: "/m/04hgtk", name: "Human head" },
  { id: "/m/0283dt1", name: "Human mouth" },
  { id: "/m/039xj_", name: "Human ear" },
  { id: "/m/06pj2k", name: "Lip" },
  { id: "/m/037p5b", name: "Cheek" },
  { id: "/m/025kyy", name: "Forehead" },
  { id: "/m/0f9swq", name: "Chin" },
  { id: "/m/027n3_", name: "Eyebrow" },
  { id: "/m/015h_t", name: "Beard" },
  { id: "/m/0ds4x", name: "Hairstyle" },
  { id: "/m/0ds5b", name: "Facial hair" },
  { id: "/m/0bby24z", name: "Moustache" },
  { id: "/m/027qw1p", name: "Feathered hair" },
  { id: "/m/01k9lj", name: "Jaw" },
  { id: "/m/0cnxs6x", name: "Tooth" },
  { id: "/m/0fjkt", name: "Tongue" },
  { id: "/m/08g_yr", name: "Temple (Body Part)" },
  { id: "/m/0dzd8", name: "Neck" },
  { id: "/m/02p0tk3", name: "Human body" },
  { id: "/m/031vtq", name: "Torso" },
  { id: "/m/01ssh5", name: "Shoulder (Body Part)" },
  { id: "/m/04_fs", name: "Muscle" },
  { id: "/m/06z04", name: "Skin" },
  { id: "/m/035r7c", name: "Human leg" },
  { id: "/m/0ytgt", name: "Child" },
  { id: "/m/0jnvp", name: "Baby" },
  { id: "/m/01bgsw", name: "Toddler" },
  { id: "/m/05r655", name: "Girl" },
  { id: "/m/01bl7v", name: "Boy" },
  { id: "/m/021dfr", name: "Youth" },
  { id: "/m/0ldpy", name: "Adolescent" },
  { id: "/m/01jfm_", name: "Vehicle registration plate" },
  { id: "/m/0d7pp", name: "Credit card" },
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
