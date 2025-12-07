import React, { useState, useEffect, useMemo } from 'react';
import { Layout } from './components/Layout';
import { Category, Expense, BudgetSettings, CATEGORY_COLORS } from './types';
import { 
  subscribeToCategories, 
  subscribeToExpenses, 
  subscribeToSettings,
  addExpense,
  addCategory,
  deleteCategory,
  updateSettings,
  updateExpense,
  deleteExpense
} from './services/firebase';
import { getFiscalPeriod, formatCurrency, getArabicDayName, isDateInPeriod } from './utils/helpers';
import { CircularStats } from './components/CircularStats';
import { DetailModal } from './components/DetailModal';
import { Plus, Trash2, Edit2, AlertCircle, Save, X, ChevronLeft, ChevronRight, RotateCcw, AlertTriangle } from 'lucide-react';

const App: React.FC = () => {
  const [activeView, setActiveView] = useState<'user' | 'admin'>('user');
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<BudgetSettings>({ totalBudget: 0 });
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fiscal Period State
  const [referenceDate, setReferenceDate] = useState(new Date());

  const fiscalPeriod = useMemo(() => {
    return getFiscalPeriod(referenceDate);
  }, [referenceDate]);

  // Load Data
  useEffect(() => {
    const unsubCat = subscribeToCategories(setCategories);
    const unsubExp = subscribeToExpenses(setExpenses);
    const unsubSet = subscribeToSettings((s) => {
      setSettings(s);
      setLoading(false);
    });

    return () => {
      unsubCat();
      unsubExp();
      unsubSet();
    };
  }, []);

  // Filtered Expenses for Current Period
  const currentPeriodExpenses = useMemo(() => {
    return expenses.filter(ex => isDateInPeriod(ex.date, fiscalPeriod))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, fiscalPeriod]);

  // --- USER VIEW STATE ---
  const [newExpense, setNewExpense] = useState({
    amount: '',
    categoryId: '',
    date: new Date().toISOString().split('T')[0],
    notes: ''
  });
  const [selectedCategoryStats, setSelectedCategoryStats] = useState<Category | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  
  // Custom Delete Confirmation State
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ isOpen: boolean, id: string | null }>({
    isOpen: false,
    id: null
  });

  // --- ADMIN VIEW STATE ---
  const [newCategory, setNewCategory] = useState({ name: '', limit: '' });

  // --- HANDLERS ---

  const handlePrevPeriod = () => {
    const newDate = new Date(fiscalPeriod.startDate);
    newDate.setMonth(newDate.getMonth() - 1);
    setReferenceDate(newDate);
  };

  const handleNextPeriod = () => {
    const newDate = new Date(fiscalPeriod.startDate);
    newDate.setMonth(newDate.getMonth() + 1);
    setReferenceDate(newDate);
  };

  const jumpToCurrent = () => {
    setReferenceDate(new Date());
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    const amountVal = parseFloat(newExpense.amount);
    if (!newExpense.amount || isNaN(amountVal) || amountVal <= 0) {
      alert("من فضلك أدخل مبلغ صحيح (أكبر من صفر)");
      return;
    }
    
    if (!newExpense.categoryId) {
      alert("من فضلك اختر الفئة الخاصة بالمصروف");
      return;
    }

    if (!newExpense.date) {
      alert("يرجى تحديد التاريخ");
      return;
    }

    setIsSubmitting(true);

    try {
      await addExpense({
        amount: amountVal,
        categoryId: newExpense.categoryId,
        date: newExpense.date,
        dayName: getArabicDayName(newExpense.date),
        notes: newExpense.notes,
        createdAt: Date.now()
      });

      // Warning if date is outside current view
      if (!isDateInPeriod(newExpense.date, fiscalPeriod)) {
         alert(`تم حفظ المصروف بنجاح!\n\nتنبيه: تاريخ المصروف (${newExpense.date}) يقع خارج الفترة المالية المعروضة حالياً (${fiscalPeriod.label}).\nيمكنك رؤيته عند الانتقال للفترة المناسبة.`);
      }

      // Reset form
      setNewExpense({
        amount: '',
        categoryId: '',
        date: new Date().toISOString().split('T')[0],
        notes: ''
      });
    } catch (error) {
      console.error(error);
      alert("حدث خطأ أثناء حفظ المصروف. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;
    
    try {
      await updateExpense(editingExpense.id, {
        amount: editingExpense.amount,
        date: editingExpense.date,
        dayName: getArabicDayName(editingExpense.date),
        notes: editingExpense.notes
      });
      setEditingExpense(null);
    } catch (error) {
      alert("فشل تعديل المصروف. يرجى المحاولة مرة أخرى.");
    }
  };

  const promptDeleteExpense = (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setDeleteConfirmation({ isOpen: true, id });
  };

  const confirmDeleteExpense = async () => {
    if (deleteConfirmation.id) {
      try {
        await deleteExpense(deleteConfirmation.id);
        setDeleteConfirmation({ isOpen: false, id: null });
      } catch (error) {
        console.error(error);
        alert("فشل حذف المصروف. تأكد من اتصالك بالإنترنت.");
      }
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.name || !newCategory.limit) return;

    // Pick a random color not used recently or just round robin
    const colorIndex = categories.length % CATEGORY_COLORS.length;
    
    await addCategory({
      name: newCategory.name,
      limit: parseFloat(newCategory.limit),
      color: CATEGORY_COLORS[colorIndex]
    });

    setNewCategory({ name: '', limit: '' });
  };

  const handleDeleteCategory = async (id: string) => {
    if (window.confirm('تحذير هام: حذف الفئة سيؤدي لحذف جميع سجلات المصاريف (الحالية والسابقة) المرتبطة بها نهائياً.\n\nهل أنت متأكد من الحذف؟')) {
      try {
        setIsSubmitting(true);
        // Cascade delete: Find and delete all expenses for this category first
        // We delete from the full 'expenses' list, not just current period
        const categoryExpenses = expenses.filter(ex => ex.categoryId === id);
        
        if (categoryExpenses.length > 0) {
           await Promise.all(categoryExpenses.map(ex => deleteExpense(ex.id)));
        }
        
        // Then delete the category
        await deleteCategory(id);
      } catch (error) {
        console.error(error);
        alert("حدث خطأ أثناء حذف الفئة أو المصاريف المرتبطة بها.");
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  // --- CALCULATIONS ---

  const getCategoryStats = (catId: string) => {
    const catExpenses = currentPeriodExpenses.filter(e => e.categoryId === catId);
    const total = catExpenses.reduce((sum, e) => sum + e.amount, 0);
    return { total, expenses: catExpenses };
  };

  const totalAllocated = categories.reduce((sum, cat) => sum + cat.limit, 0);
  const totalSpentAll = currentPeriodExpenses.reduce((sum, ex) => sum + ex.amount, 0);
  const isCurrentPeriod = isDateInPeriod(new Date().toISOString(), fiscalPeriod);

  // --- RENDER ---

  if (loading) {
    return <div className="h-screen flex items-center justify-center text-primary font-bold text-xl">جاري التحميل...</div>;
  }

  return (
    <Layout activeView={activeView} onChangeView={setActiveView}>
      
      {/* ---------------- USER VIEW ---------------- */}
      {activeView === 'user' && (
        <div className="space-y-8 animate-fade-in">
          
          {/* Fiscal Period Header */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-500 rounded-2xl p-4 text-white shadow-lg relative overflow-hidden">
             {/* Navigation Header */}
             <div className="flex items-center justify-between mb-4 relative z-10">
                <button 
                  onClick={handlePrevPeriod} 
                  className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition active:scale-95 flex items-center justify-center"
                  aria-label="الفترة السابقة"
                >
                  <ChevronRight size={20} />
                </button>
                
                <div className="text-center">
                   <p className="text-xs opacity-80 mb-1">الفترة المالية</p>
                   <h2 className="text-lg font-bold dir-ltr inline-block">
                     {fiscalPeriod.label}
                   </h2>
                </div>

                <button 
                  onClick={handleNextPeriod} 
                  className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition active:scale-95 flex items-center justify-center"
                  aria-label="الفترة التالية"
                >
                  <ChevronLeft size={20} />
                </button>
             </div>
             
             {/* Reset Button (Only if not current) */}
             {!isCurrentPeriod && (
               <button 
                 onClick={jumpToCurrent}
                 className="absolute top-3 left-3 p-1.5 bg-white/10 rounded-full text-white/80 hover:bg-white/20 hover:text-white transition z-20"
                 title="العودة للشهر الحالي"
               >
                 <RotateCcw size={14} />
               </button>
             )}
             
             {/* Stats */}
             <div className="flex justify-center gap-4 text-sm border-t border-white/20 pt-3 relative z-10">
                <div>
                  <p className="opacity-75 text-xs">إجمالي المصروف</p>
                  <p className="font-bold">{formatCurrency(totalSpentAll)}</p>
                </div>
                <div className="w-px bg-white/30"></div>
                <div>
                  <p className="opacity-75 text-xs">المتبقي من الميزانية</p>
                  <p className="font-bold">{formatCurrency(settings.totalBudget - totalSpentAll)}</p>
                </div>
             </div>
          </div>

          {/* Add Expense Form */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Plus size={20} className="text-primary" />
              إضافة مصروف جديد
            </h3>
            <form onSubmit={handleAddExpense} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">المبلغ (ج.م)</label>
                  <input 
                    type="number" 
                    value={newExpense.amount}
                    onChange={e => setNewExpense({...newExpense, amount: e.target.value})}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition"
                    placeholder="0.00"
                    
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">التاريخ</label>
                  <input 
                    type="date" 
                    value={newExpense.date}
                    onChange={e => setNewExpense({...newExpense, date: e.target.value})}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition text-sm"
                    
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">الفئة</label>
                {categories.length === 0 ? (
                  <p className="text-sm text-red-500 bg-red-50 p-3 rounded-xl border border-red-100 text-center">
                    لا توجد فئات مضافة. يرجى الذهاب للإعدادات وإضافة فئات أولاً.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {categories.map(cat => {
                      const stats = getCategoryStats(cat.id);
                      const remaining = cat.limit - stats.total;
                      const isSelected = newExpense.categoryId === cat.id;
                      
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setNewExpense({...newExpense, categoryId: cat.id})}
                          className={`p-2 rounded-xl border text-center transition relative overflow-hidden ${isSelected ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500 shadow-sm' : 'border-gray-200 hover:border-blue-300'}`}
                        >
                          <p className="text-xs font-bold text-gray-800 truncate">{cat.name}</p>
                          <p className={`text-[10px] ${remaining < 0 ? 'text-red-500' : 'text-gray-400'}`}>
                             {remaining < 0 ? 'تجاوز' : 'متبقي'} {formatCurrency(Math.abs(remaining))}
                          </p>
                          {isSelected && (
                             <div className="absolute top-1 left-1 w-2 h-2 bg-blue-500 rounded-full"></div>
                          )}
                          {remaining < 0 && (
                            <div className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">ملاحظات (اختياري)</label>
                <input 
                  type="text" 
                  value={newExpense.notes}
                  onChange={e => setNewExpense({...newExpense, notes: e.target.value})}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition"
                  placeholder="مثال: خضار، فاتورة كهرباء..."
                />
              </div>

              <div className="pt-2">
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className={`w-full bg-primary text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-500/30 active:scale-95 transition flex items-center justify-center gap-2 ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      جاري الحفظ...
                    </>
                  ) : 'حفظ المصروف'}
                </button>
              </div>
            </form>
          </div>

          {/* Statistical Balls */}
          <div className="space-y-3">
             <h3 className="text-lg font-bold text-gray-800">نظرة عامة (اضغط للتفاصيل)</h3>
             <div className="flex flex-wrap justify-center gap-6 py-4">
                {categories.map(cat => {
                  const { total } = getCategoryStats(cat.id);
                  return (
                    <CircularStats
                      key={cat.id}
                      categoryName={cat.name}
                      color={cat.color}
                      limit={cat.limit}
                      spent={total}
                      onClick={() => setSelectedCategoryStats(cat)}
                    />
                  );
                })}
             </div>
          </div>

          {/* Expense Log (Grouped by Category for overview, or List) */}
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-gray-800 mb-2 border-b pb-2">سجل المصاريف حسب الفئات</h3>
            
            {categories.map(cat => {
              const { total, expenses: catExpenses } = getCategoryStats(cat.id);
              if (catExpenses.length === 0) return null;

              const remaining = cat.limit - total;

              return (
                <div key={cat.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                  <div 
                    className="p-3 flex justify-between items-center text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    <span className="font-bold">{cat.name}</span>
                    <span className="text-xs bg-black/20 px-2 py-1 rounded-full">
                       متبقي: {formatCurrency(remaining)}
                    </span>
                  </div>
                  
                  <div className="divide-y divide-gray-100">
                    {catExpenses.slice(0, 3).map(ex => (
                       <div key={ex.id} className="p-3 flex justify-between items-center hover:bg-gray-50 group">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-gray-800">{formatCurrency(ex.amount)}</span>
                              {ex.notes && <span className="text-xs text-gray-500">({ex.notes})</span>}
                            </div>
                            <span className="text-[10px] text-gray-400 block mt-0.5">
                              {ex.dayName} {ex.date}
                            </span>
                          </div>
                          <div className="flex gap-2 relative z-10">
                             <button 
                               type="button"
                               onClick={(e) => { e.stopPropagation(); setEditingExpense(ex); }} 
                               className="text-blue-500 p-2 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer active:scale-95"
                               aria-label="تعديل"
                             >
                               <Edit2 size={18} />
                             </button>
                             <button 
                               type="button"
                               onClick={(e) => promptDeleteExpense(ex.id, e)} 
                               className="text-red-500 p-2 hover:bg-red-50 rounded-lg transition-colors cursor-pointer active:scale-95"
                               title="حذف"
                               aria-label="حذف"
                             >
                               <Trash2 size={18} />
                             </button>
                          </div>
                       </div>
                    ))}
                    {catExpenses.length > 3 && (
                      <button 
                        onClick={() => setSelectedCategoryStats(cat)}
                        className="w-full py-2 text-center text-xs text-blue-500 hover:bg-blue-50"
                      >
                        عرض المزيد ({catExpenses.length - 3})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* ---------------- ADMIN VIEW ---------------- */}
      {activeView === 'admin' && (
        <div className="space-y-6 animate-fade-in">
          <h2 className="text-2xl font-bold text-gray-800 mb-6">إعدادات النظام</h2>

          {/* Global Budget Setting */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="font-bold text-gray-700 mb-3">الميزانية الشهرية الكلية</h3>
            <div className="flex gap-3">
               <input 
                 type="number"
                 value={settings.totalBudget}
                 onChange={(e) => updateSettings({ ...settings, totalBudget: parseFloat(e.target.value) || 0 })}
                 className="flex-1 p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-lg"
               />
               <div className="bg-gray-100 p-3 rounded-xl flex items-center justify-center min-w-[60px] font-bold text-gray-500">
                 ج.م
               </div>
            </div>
          </div>

          {/* Allocation Progress */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
             <div className="flex justify-between mb-2">
               <span className="text-sm font-bold text-gray-600">توزيع الميزانية على الفئات</span>
               <span className="text-sm font-bold text-primary">
                 {formatCurrency(totalAllocated)} / {formatCurrency(settings.totalBudget)}
               </span>
             </div>
             <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden">
                <div 
                  className={`h-full transition-all duration-500 ${totalAllocated > settings.totalBudget ? 'bg-red-500' : 'bg-green-500'}`}
                  style={{ width: `${Math.min((totalAllocated / settings.totalBudget) * 100, 100)}%` }}
                ></div>
             </div>
             {totalAllocated > settings.totalBudget && (
               <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
                 <AlertCircle size={12} />
                 تنبيه: مجموع حدود الفئات يتجاوز الميزانية الكلية!
               </p>
             )}
          </div>

          {/* Add Category */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="font-bold text-gray-700 mb-4">إضافة فئة جديدة</h3>
            <form onSubmit={handleAddCategory} className="space-y-3">
               <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">اسم الفئة</label>
                  <input 
                    type="text" 
                    value={newCategory.name}
                    onChange={e => setNewCategory({...newCategory, name: e.target.value})}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl"
                    placeholder="طعام، مواصلات، إيجار..."
                    required
                  />
               </div>
               <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">الحد الأقصى (الميزانية)</label>
                  <input 
                    type="number" 
                    value={newCategory.limit}
                    onChange={e => setNewCategory({...newCategory, limit: e.target.value})}
                    className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl"
                    placeholder="0.00"
                    required
                  />
               </div>
               <button type="submit" className="w-full bg-secondary text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2">
                 <Save size={18} />
                 حفظ الفئة
               </button>
            </form>
          </div>

          {/* Categories List */}
          <div className="space-y-3">
             <h3 className="font-bold text-gray-700">الفئات الحالية</h3>
             {categories.map(cat => (
               <div key={cat.id} className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-4 h-4 rounded-full" style={{ backgroundColor: cat.color }}></div>
                    <div>
                      <p className="font-bold text-gray-800">{cat.name}</p>
                      <p className="text-xs text-gray-500">الحد: {formatCurrency(cat.limit)}</p>
                    </div>
                  </div>
                  <button onClick={() => handleDeleteCategory(cat.id)} className="p-2 text-red-500 bg-red-50 rounded-lg">
                    <Trash2 size={16} />
                  </button>
               </div>
             ))}
          </div>

        </div>
      )}

      {/* ---------------- MODALS ---------------- */}
      
      {/* Category Details Modal */}
      {selectedCategoryStats && (
        <DetailModal
          isOpen={!!selectedCategoryStats}
          onClose={() => setSelectedCategoryStats(null)}
          category={selectedCategoryStats}
          expenses={currentPeriodExpenses.filter(e => e.categoryId === selectedCategoryStats.id)}
          onEdit={(ex) => {
            setSelectedCategoryStats(null); // Close detail modal to show edit
            setEditingExpense(ex);
          }}
          onDelete={promptDeleteExpense}
        />
      )}

      {/* Edit Expense Modal */}
      {editingExpense && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl">
            <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
              <Edit2 size={18} className="text-blue-500"/> تعديل المصروف
            </h3>
            <form onSubmit={handleUpdateExpense} className="space-y-4">
               <div>
                 <label className="text-xs text-gray-500">المبلغ</label>
                 <input 
                   type="number" 
                   value={editingExpense.amount}
                   onChange={e => setEditingExpense({...editingExpense, amount: parseFloat(e.target.value)})}
                   className="w-full p-2 border rounded-lg"
                 />
               </div>
               <div>
                 <label className="text-xs text-gray-500">التاريخ</label>
                 <input 
                   type="date" 
                   value={editingExpense.date}
                   onChange={e => setEditingExpense({...editingExpense, date: e.target.value})}
                   className="w-full p-2 border rounded-lg"
                 />
               </div>
               <div>
                 <label className="text-xs text-gray-500">ملاحظات</label>
                 <input 
                   type="text" 
                   value={editingExpense.notes}
                   onChange={e => setEditingExpense({...editingExpense, notes: e.target.value})}
                   className="w-full p-2 border rounded-lg"
                 />
               </div>
               <div className="flex gap-2 pt-2">
                 <button type="submit" className="flex-1 bg-blue-600 text-white py-2 rounded-lg">حفظ</button>
                 <button type="button" onClick={() => setEditingExpense(null)} className="flex-1 bg-gray-200 text-gray-700 py-2 rounded-lg">إلغاء</button>
               </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (NEW) */}
      {deleteConfirmation.isOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
           <div className="bg-white rounded-2xl w-full max-w-xs p-6 shadow-2xl text-center transform scale-100 transition-transform">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
                <Trash2 size={32} />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">حذف المصروف؟</h3>
              <p className="text-sm text-gray-500 mb-6">هل أنت متأكد من أنك تريد حذف هذا المصروف نهائياً؟ لا يمكن التراجع عن هذا الإجراء.</p>
              
              <div className="flex gap-3">
                 <button 
                   onClick={confirmDeleteExpense}
                   className="flex-1 bg-red-500 text-white py-2.5 rounded-xl font-bold hover:bg-red-600 transition"
                 >
                   نعم، احذف
                 </button>
                 <button 
                   onClick={() => setDeleteConfirmation({ isOpen: false, id: null })}
                   className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-xl font-bold hover:bg-gray-200 transition"
                 >
                   إلغاء
                 </button>
              </div>
           </div>
        </div>
      )}

    </Layout>
  );
};

export default App;