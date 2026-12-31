// Sample week shown until the backend serves the real one (step 2).
const dish = {
  lentilles: 'Salade de lentilles',
  quiche: 'Quiche aux poireaux',
  omelette: 'Omelette aux champignons',
  curry: 'Curry de pois chiches',
  crepes: 'Crêpes salées',
  lasagnes: 'Lasagnes',
  soupe: 'Soupe de potiron',
  rizsaute: 'Riz sauté aux légumes',
  pates: 'Spaghettis à la tomate',
  saladeriz: 'Salade de riz',
  croque: 'Croque-monsieur',
  poulet: 'Poulet rôti',
};
type Photo = keyof typeof dish;

const meal = (photo: Photo, eaters = 'Toute la famille') => ({ name: dish[photo], photo: `/sample/${photo}.jpg`, eaters });
export type Meal = ReturnType<typeof meal>;

export const sampleWeek = {
  label: 'Du 4 au 10 janvier',
  initials: ['M', 'C', 'L', 'Z'],
  days: [
    { name: 'Lundi 4', lunch: meal('lentilles'), dinner: meal('quiche') },
    { name: 'Mardi 5', lunch: meal('omelette', 'Sans Mathieu, autre plat pour Zoé'), dinner: meal('curry') },
    { name: 'Mercredi 6', lunch: meal('crepes'), dinner: meal('lasagnes') },
    { name: 'Jeudi 7', lunch: meal('saladeriz', 'Sans Camille'), dinner: meal('soupe') },
    { name: 'Vendredi 8', lunch: meal('croque'), dinner: meal('rizsaute', 'Sans Léo') },
    { name: 'Samedi 9', lunch: meal('pates'), dinner: meal('quiche') },
    { name: 'Dimanche 10', lunch: meal('poulet'), dinner: meal('soupe') },
  ],
};
