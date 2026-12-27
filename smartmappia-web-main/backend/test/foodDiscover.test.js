'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pickDiscoveries } = require('../controllers/food/restaurantsController');

const dish = (id, name, merchant) => ({ id, name, price: 100, image_url: `/${id}.jpg`, merchant_id: merchant, merchant_name: merchant });

test('only offers cravings that a menu really has, each with its own photo', () => {
  const { cravings } = pickDiscoveries([dish(1, 'Chicken Pancit', 'a'), dish(2, 'Pancit Canton', 'a'), dish(3, 'Beef Sisig', 'b')]);
  assert.deepEqual(cravings.map((c) => [c.label, c.image]), [['Chicken', '/1.jpg'], ['Pancit', '/2.jpg'], ['Sisig', '/3.jpg']]);
});

test('dish row alternates restaurants and never repeats a photo', () => {
  const rows = [dish(1, 'A1', 'a'), dish(2, 'A2', 'a'), dish(3, 'A3', 'a'), dish(4, 'B1', 'b'), { ...dish(5, 'B2', 'b'), image_url: '/1.jpg' }];
  const { dishes } = pickDiscoveries(rows, { dishes: 4 });
  assert.deepEqual(dishes.map((d) => d.name), ['A1', 'B1', 'A2', 'A3']);
});

test('an empty catalogue gives empty sections', () => {
  assert.deepEqual(pickDiscoveries([]), { cravings: [], dishes: [] });
});
