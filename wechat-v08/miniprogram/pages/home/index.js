const I = require('../../lib/inventory');
const KEY = 'fridge-v08-wechat-1';
const copy = value => JSON.parse(JSON.stringify(value));
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
Page({
  data: { foods: [], dishes: [], shopping: [], modal: '', drawer: false, draft: {}, custom: '', shopName: '', options: [], dropdownOpen: -1, canFinish: false },
  onLoad() {
    try { this.state = wx.getStorageSync(KEY) || { foods: [], dishes: [], manualShopping: [] }; }
    catch (_) { this.storageReadFailed = true; this.state = { foods: [], dishes: [], manualShopping: [] }; this.notify('读取本机数据失败，请退出后重试，原数据未覆盖'); }
    this.refresh();
  },
  notify(title) { wx.showToast({ title, icon: 'none' }); },
  refresh() {
    const s = this.state;
    const allocation = I.allocateInventory(s.dishes, s.foods);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const foods = I.getFridgeFoods(s.foods, s.dishes).map(f => {
      const date = new Date(f.createdAt); date.setHours(0, 0, 0, 0);
      const days = Math.max(0, Math.round((today - date) / 86400000));
      return { ...f, available: I.getAvailableStock(f.name, s.dishes, s.foods), age: days <= 3 ? 'fresh' : days <= 5 ? 'aging' : 'old' };
    });
    const dishes = s.dishes.map(d => ({ ...d, missing: I.getDishShortages(d, allocation.get(d.id)).length > 0 }));
    const shopping = I.getShoppingNeeds(s.dishes, s.foods, s.manualShopping);
    this.setData({ foods, dishes, shopping, options: s.foods.map(f => f.name) });
    if (this.storageReadFailed) return;
    try { wx.setStorageSync(KEY, s); } catch (_) { this.notify('保存失败，请检查设备存储空间'); }
  },
  openDrawer() { this.setData({ drawer: true }); },
  closeDrawer() { this.setData({ drawer: false }); },
  close() { this.setData({ modal: '', custom: '', dropdownOpen: -1 }); },
  noop() { },
  openFood(e) {
    const f = this.state.foods.find(x => x.id === e.currentTarget.dataset.id);
    this.setData({ modal: 'food', draft: f ? { ...copy(f), qty: I.getAvailableStock(f.name, this.state.dishes, this.state.foods) } : { name: '', qty: 1 } });
  },
  inputName(e) { this.setData({ 'draft.name': e.detail.value }); },
  foodStep(e) { this.setData({ 'draft.qty': Math.max(0, this.data.draft.qty + Number(e.currentTarget.dataset.delta)) }); },
  saveFood() {
    const draft = this.data.draft, name = draft.name.trim();
    if (!name) return this.notify('请输入食材名称');
    if (!Number.isFinite(draft.qty) || draft.qty < 0 || !Number.isInteger(draft.qty * 2)) return this.notify('数量请填写 0 或 0.5 的倍数');
    if (this.state.foods.some(f => f.name === name && f.id !== draft.id)) return this.notify('冰箱已有同名食材');
    const f = this.state.foods.find(x => x.id === draft.id);
    if (f) {
      const reserved = this.state.dishes.reduce((sum, d) => sum + (I.allocateInventory(this.state.dishes, this.state.foods).get(d.id).get(f.name) || 0), 0);
      const old = f.name; f.name = name; f.qty = draft.qty + reserved;
      this.state.dishes.forEach(d => d.items.forEach(x => { if (x.food === old) x.food = name; }));
    } else this.state.foods.push({ id: id(), name, qty: draft.qty, createdAt: new Date().toISOString() });
    this.close(); this.refresh();
  },
  deleteFood() { this.state.foods = this.state.foods.filter(f => f.id !== this.data.draft.id); this.close(); this.refresh(); },
  openDish(e) {
    const d = this.state.dishes.find(x => x.id === e.currentTarget.dataset.id);
    this.setData({ modal: 'dish', draft: d ? { ...copy(d), items: d.items.map(x => ({ ...x, selected: true })) } : { name: '', items: [{ food: '', qty: .5, selected: false }] }, custom: '', dropdownOpen: -1 });
   this.updateIngredientStock(); },
  ingredientIndex(e) {
    const raw = e?.currentTarget?.dataset?.index;
    const i = raw === undefined || raw === null || raw === '' ? -1 : Number(raw);
    return this.data.modal === 'dish' && Number.isInteger(i) && i >= 0 && i < this.data.draft.items.length && this.data.draft.items[i] ? i : -1;
  },
  toggleDropdown(e) {
    const i = this.ingredientIndex(e); if (i < 0) return;
    this.setData({ dropdownOpen: this.data.dropdownOpen === i ? -1 : i });
    this.updateIngredientStock();
  },
  chooseFood(e) {
    const i = this.ingredientIndex(e), food = e.currentTarget.dataset.food;
    if (i < 0 || !this.state.foods.some(f => f.name === food)) return;
    if (this.data.draft.items.some((x, j) => j !== i && x.food === food)) return;
    this.setData({ [`draft.items[${i}].food`]: food, [`draft.items[${i}].selected`]: true, dropdownOpen: -1 });
    this.updateIngredientStock();
  },
  updateIngredientStock() {
    const draft = this.data.draft;
    if (this.data.modal !== 'dish') return;
    const position = this.state.dishes.findIndex(d => d.id === draft.id);
    const others = position < 0 ? this.state.dishes : this.state.dishes.slice(0, position);
    const items = draft.items.map(item => {
      const available = item.food ? I.getAvailableStock(item.food, others, this.state.foods) : 0;
      return { ...item, available, shortage: item.selected && item.food ? Math.max(0, item.qty - available) : 0 };
    });
    const optionLabels = this.state.foods.map(f => f.name + ' · 可用 ' + I.getAvailableStock(f.name, others, this.state.foods) + ' 份');
    const foodOptions = this.state.foods.map(f => ({
      name: f.name,
      available: I.getAvailableStock(f.name, others, this.state.foods),
      chosen: draft.items[this.data.dropdownOpen]?.food === f.name,
      disabled: draft.items.some((x, i) => i !== this.data.dropdownOpen && x.food === f.name)
    }));
    const preview = { id: draft.id || '__draft__', items: items.filter(x => x.selected && x.food) };
    const candidates = draft.id ? this.state.dishes.map(d => d.id === draft.id ? preview : d) : [...this.state.dishes, preview];
    const allocations = I.allocateInventory(candidates, this.state.foods);
    const canFinish = preview.items.length > 0 && I.getDishShortages(preview, allocations.get(preview.id) || new Map()).length === 0;
    this.setData({ 'draft.items': items, optionLabels, foodOptions, canFinish });
  },
  rowAdd() { this.setData({ dropdownOpen: -1, 'draft.items': [...this.data.draft.items, { food: '', qty: .5, selected: false }] });  this.updateIngredientStock(); },
  rowRemove(e) {
    const index = this.ingredientIndex(e); if (index < 0) return;
    this.setData({ dropdownOpen: -1 });
    const items = copy(this.data.draft.items); items.splice(index, 1);
    this.setData({ 'draft.items': items.length ? items : [{ food: '', qty: .5, selected: false }] });
   this.updateIngredientStock(); },
  selectFood(e) {
    const index = this.ingredientIndex(e), food = this.data.options[Number(e.detail.value)];
    if (index < 0 || !food) return;
    if (this.data.draft.items.some((x, i) => i !== index && x.food === food)) return this.notify('这项食材已添加');
    this.setData({ [`draft.items[${index}].food`]: food, [`draft.items[${index}].selected`]: true });
   this.updateIngredientStock(); },
  toggleRow(e) { const i = this.ingredientIndex(e); if (i < 0) return; this.setData({ [`draft.items[${i}].selected`]: !this.data.draft.items[i].selected });  this.updateIngredientStock(); },
  rowStep(e) {
    const i = this.ingredientIndex(e); if (i < 0) return;
    const delta = Number(e.currentTarget.dataset.delta);
    const qty = this.data.draft.items[i].qty;
    if (![.5, -.5].includes(delta) || !Number.isFinite(qty)) return;
    this.setData({ [`draft.items[${i}].qty`]: Math.max(.5, qty + delta) });
   this.updateIngredientStock(); },
  inputCustom(e) { this.setData({ custom: e.detail.value }); },
  customAdd() {
    const food = this.data.custom.trim(); if (!food) return;
    if (this.data.draft.items.some(x => x.food === food)) return this.notify('这项食材已添加');
    this.setData({ 'draft.items': [...this.data.draft.items, { food, qty: .5, selected: true }], custom: '' });
   this.updateIngredientStock(); },
  validDish() {
    const draft = this.data.draft, name = draft.name.trim();
    const items = draft.items.filter(x => x.selected && x.food).map(x => ({ food: x.food, qty: x.qty }));
    if (!name || !items.length) { this.notify(!name ? '请输入菜名' : '至少选择一种食材'); return null; }
    if (items.some(x => !Number.isFinite(x.qty) || x.qty < .5 || !Number.isInteger(x.qty * 2))) { this.notify('食材份数异常，请调整后保存'); return null; }
    return { id: draft.id || id(), name, items };
  },
  saveDish() {
    const dish = this.validDish(); if (!dish) return;
    const i = this.state.dishes.findIndex(x => x.id === dish.id);
    if (i < 0) this.state.dishes.push(dish); else this.state.dishes[i] = dish;
    this.close(); this.refresh();
  },
  deleteDish() { this.state.dishes = this.state.dishes.filter(d => d.id !== this.data.draft.id); this.close(); this.refresh(); },
  doneDish() {
    const dish = this.validDish(); if (!dish) return;
    if (!this.data.canFinish) return this.notify('库存不足，不能标记吃完');
    const result = I.consumeDish(dish, this.state.dishes, this.state.foods);
    if (!result.ok) return this.notify('库存不足，不能标记吃完');
    this.state.dishes = this.state.dishes.filter(d => d.id !== dish.id); this.close(); this.refresh();
  },
  inputShop(e) { this.setData({ shopName: e.detail.value }); },
  addShopping() {
    const name = this.data.shopName.trim(); if (!name) return;
    if (!this.state.manualShopping.includes(name)) this.state.manualShopping.push(name);
    this.setData({ shopName: '' }); this.refresh();
  },
  buy(e) {
    const name = e.currentTarget.dataset.name;
    const qty = I.getRestockAmount(name, this.state.dishes, this.state.foods);
    const f = this.state.foods.find(x => x.name === name);
    if (qty > 0) { if (f) f.qty += qty; else this.state.foods.push({ id: id(), name, qty, createdAt: new Date().toISOString() }); }
    this.state.manualShopping = this.state.manualShopping.filter(x => x !== name); this.refresh();
  }
});
