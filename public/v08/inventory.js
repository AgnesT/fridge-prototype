export function allocateInventory(dishes, foods) {
  const remaining = new Map(foods.map(food => [food.name, Math.max(0, Number(food.qty) || 0)]));
  const allocations = new Map();
  for (const dish of dishes) {
    const perFood = new Map();
    for (const item of dish.items || []) {
      const need = Math.max(0, Number(item.qty) || 0);
      const free = remaining.get(item.food) || 0;
      const allocated = Math.min(free, need);
      perFood.set(item.food, (perFood.get(item.food) || 0) + allocated);
      remaining.set(item.food, Math.max(0, free - allocated));
    }
    allocations.set(dish.id, perFood);
  }
  return allocations;
}
export function getDishShortages(dish, allocation) {
  return (dish.items || []).filter(item => (allocation.get(item.food) || 0) + 1e-9 < Number(item.qty || 0));
}
export function getShoppingNeeds(dishes, foods, currentShopping = []) {
  const recipeNames = new Set(dishes.flatMap(dish => (dish.items || []).map(item => item.food).filter(Boolean)));
  const manual = currentShopping.filter(name => !recipeNames.has(name));
  const stock = new Map(foods.map(food => [food.name, Math.max(0, Number(food.qty) || 0)]));
  const demand = new Map();
  for (const dish of dishes) for (const item of dish.items || []) {
    if (item.food) demand.set(item.food, (demand.get(item.food) || 0) + Math.max(0, Number(item.qty) || 0));
  }
  const deficits = [...demand].filter(([name, qty]) => qty - (stock.get(name) || 0) > 1e-9).map(([name]) => name);
  return [...new Set([...manual, ...deficits])];
}
export function getRestockAmount(name, dishes, foods) {
  const demand = dishes.reduce((sum, dish) => sum + (dish.items || []).filter(item => item.food === name).reduce((n, item) => n + Math.max(0, Number(item.qty) || 0), 0), 0);
  const stock = Math.max(0, Number(foods.find(food => food.name === name)?.qty) || 0);
  return demand > 0 ? Math.max(0, Math.round((demand - stock) * 100) / 100) : 1;
}
