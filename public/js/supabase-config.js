// Cấu hình và khởi tạo Supabase Client

// Thông tin kết nối Supabase (Updated)
const SUPABASE_URL = 'https://abvvhzvedobpmdgdtfba.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFidnZoenZlZG9icG1kZ2R0ZmJhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI1MzIxMDcsImV4cCI6MjA3ODEwODEwN30.x-lHCiZrIpTlBaNsh-dmeT9_sDLJREk9HPaohwNqhLg';

// Biến global để lưu Supabase client
let supabaseClient = null;

/**
 * Khởi tạo Supabase client
 * @returns {Object} Supabase client instance
 */
function initSupabase() {
    if (!window.supabase) {
        console.error(' Supabase library chưa được load');
        return null;
    }
    
    if (!supabaseClient) {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        console.log(' Supabase client đã được khởi tạo');
    }
    
    return supabaseClient;
}

/**
 * Lấy Supabase client instance
 * @returns {Object} Supabase client
 */
function getSupabaseClient() {
    if (!supabaseClient) {
        return initSupabase();
    }
    return supabaseClient;
}

/**
 * Kiểm tra trạng thái đăng nhập
 * @returns {Promise<Object|null>} User session hoặc null
 */
async function getCurrentSession() {
    const client = getSupabaseClient();
    if (!client) return null;
    
    try {
        const { data: { session }, error } = await client.auth.getSession();
        if (error) throw error;
        return session;
    } catch (error) {
        console.error('Lỗi khi lấy session:', error);
        return null;
    }
}

/**
 * Lấy thông tin người dùng hiện tại
 * @returns {Promise<Object|null>} User object hoặc null
 */
async function getCurrentUser() {
    const session = await getCurrentSession();
    return session ? session.user : null;
}

/**
 * Đăng nhập với email và password
 * @param {string} email - Email đăng nhập
 * @param {string} password - Mật khẩu
 * @returns {Promise<Object>} Kết quả đăng nhập
 */
async function signIn(email, password) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { data, error } = await client.auth.signInWithPassword({
        email,
        password
    });
    
    if (error) throw error;
    return data;
}

/**
 * Đăng ký tài khoản mới
 * @param {Object} userData - Thông tin người dùng
 * @returns {Promise<Object>} Kết quả đăng ký
 */
async function signUp(userData) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { email, password, fullName, phone, username } = userData;
    
    const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: `${window.location.origin}/pages/auth-callback.html`,
            data: {
                full_name: fullName,
                phone: phone,
                username: username
            }
        }
    });
    
    if (error) throw error;
    return data;
}

/**
 * Đăng xuất
 * @returns {Promise<void>}
 */
async function signOut() {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { error } = await client.auth.signOut();
    if (error) throw error;
    
    // Xóa dữ liệu local
    localStorage.removeItem('currentUser');
    localStorage.removeItem('rememberLogin');
}

/**
 * Đặt lại mật khẩu
 * @param {string} email - Email nhận link reset
 * @returns {Promise<void>}
 */
async function resetPassword(email) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/pages/reset-password.html`
    });
    
    if (error) throw error;
}

/**
 * Lưu lịch sử phân loại vào Supabase
 * @param {Object} classificationData - Dữ liệu phân loại
 * @param {string} imageId - ID của ảnh đã upload (nếu có)
 * @returns {Promise<Object>} Kết quả lưu prediction
 */
async function saveClassificationHistory(classificationData, imageId = null) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    // Tìm category_id dựa trên waste_type
    const { data: category } = await client
        .from('waste_categories')
        .select('category_id')
        .eq('name', classificationData.type)
        .single();
    
    // Lưu vào bảng predictions
    const { data, error } = await client
        .from('predictions')
        .insert([{
            image_id: imageId,
            category_id: category?.category_id || null,
            model_id: null, // Có thể thêm sau nếu có model cụ thể
            confidence: classificationData.confidence / 100, // Convert % sang decimal
            bbox_x1: null,
            bbox_y1: null,
            bbox_x2: null,
            bbox_y2: null,
            created_at: new Date().toISOString()
        }])
        .select();
    
    if (error) throw error;
    return data;
}

/**
 * Lấy lịch sử phân loại của user
 * @param {Object} filters - Bộ lọc (dateFilter, typeFilter, limit)
 * @returns {Promise<Array>} Danh sách lịch sử
 */
async function getClassificationHistory(filters = {}) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    // Join predictions với images và waste_categories
    let query = client
        .from('predictions')
        .select(`
            prediction_id,
            confidence,
            created_at,
            images (
                image_id,
                file_path,
                status,
                user_id
            ),
            waste_categories (
                category_id,
                name,
                description,
                bin_color,
                guide_text
            )
        `)
        .eq('images.user_id', session.user.id)
        .order('created_at', { ascending: false });
    
    // Áp dụng bộ lọc theo loại
    if (filters.typeFilter && filters.typeFilter !== 'all') {
        query = query.eq('waste_categories.name', filters.typeFilter);
    }
    
    // Áp dụng bộ lọc theo ngày
    if (filters.dateFilter && filters.dateFilter !== 'all') {
        const now = new Date();
        let startDate;
        
        switch (filters.dateFilter) {
            case 'today':
                startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                break;
            case 'week':
                startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                break;
            case 'month':
                startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                break;
        }
        
        if (startDate) {
            query = query.gte('created_at', startDate.toISOString());
        }
    }
    
    // Giới hạn số lượng
    if (filters.limit) {
        query = query.limit(filters.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return data || [];
}

/**
 * Xóa một prediction
 * @param {number} predictionId - ID của prediction cần xóa
 * @returns {Promise<void>}
 */
async function deleteClassificationHistory(predictionId) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    // Xóa prediction (cascade sẽ xóa các bảng liên quan nếu có)
    const { error } = await client
        .from('predictions')
        .delete()
        .eq('prediction_id', predictionId);
    
    if (error) throw error;
}

/**
 * Lấy thống kê của user
 * @returns {Promise<Object>} Thống kê
 */
async function getUserStatistics() {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    const { data, error } = await client
        .from('predictions')
        .select(`
            confidence,
            waste_categories (name),
            images!inner (user_id)
        `)
        .eq('images.user_id', session.user.id);
    
    if (error) throw error;
    
    // Tính toán thống kê
    const stats = {
        total: data.length,
        avgConfidence: data.length > 0 
            ? ((data.reduce((sum, item) => sum + (item.confidence * 100), 0) / data.length).toFixed(1))
            : 0,
        byType: {}
    };
    
    // Đếm theo loại
    data.forEach(item => {
        const typeName = item.waste_categories?.name || 'Unknown';
        stats.byType[typeName] = (stats.byType[typeName] || 0) + 1;
    });
    
    return stats;
}

/**
 * Upload ảnh lên Supabase Storage và lưu metadata
 * @param {File} file - File ảnh
 * @returns {Promise<Object>} Thông tin ảnh đã upload
 */
async function uploadImage(file) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    // Upload file vào storage
    const fileName = `${session.user.id}/${Date.now()}_${file.name}`;
    const { data: uploadData, error: uploadError } = await client.storage
        .from('waste-images')
        .upload(fileName, file);
    
    if (uploadError) throw uploadError;
    
    // Lưu metadata vào bảng images
    const { data: imageData, error: imageError } = await client
        .from('images')
        .insert([{
            user_id: session.user.id,
            file_path: uploadData.path,
            status: 'pending',
            upload_time: new Date().toISOString()
        }])
        .select()
        .single();
    
    if (imageError) throw imageError;
    
    return imageData;
}

/**
 * Gửi feedback cho prediction
 * @param {Object} feedbackData - Dữ liệu feedback
 * @returns {Promise<Object>} Feedback đã lưu
 */
async function submitFeedback(feedbackData) {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const session = await getCurrentSession();
    if (!session) throw new Error('Người dùng chưa đăng nhập');
    
    const { data, error } = await client
        .from('feedbacks')
        .insert([{
            user_id: session.user.id,
            image_id: feedbackData.imageId,
            comment: feedbackData.comment || null,
            corrected_category_id: feedbackData.correctedCategoryId || null,
            created_at: new Date().toISOString()
        }])
        .select();
    
    if (error) throw error;
    return data;
}

/**
 * Lấy tất cả waste categories
 * @returns {Promise<Array>} Danh sách categories
 */
async function getWasteCategories() {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { data, error } = await client
        .from('waste_categories')
        .select('*')
        .order('name');
    
    if (error) throw error;
    return data || [];
}

/**
 * Lấy thông tin AI model đang active
 * @returns {Promise<Object>} Model info
 */
async function getActiveModel() {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase client chưa được khởi tạo');
    
    const { data, error } = await client
        .from('ai_models')
        .select('*')
        .eq('is_active', true)
        .order('deployed_at', { ascending: false })
        .limit(1)
        .single();
    
    if (error) throw error;
    return data;
}

// Export các hàm để sử dụng
window.SupabaseService = {
    initSupabase,
    getSupabaseClient,
    getCurrentSession,
    getCurrentUser,
    signIn,
    signUp,
    signOut,
    resetPassword,
    saveClassificationHistory,
    getClassificationHistory,
    deleteClassificationHistory,
    getUserStatistics,
    uploadImage,
    submitFeedback,
    getWasteCategories,
    getActiveModel
};

// Tự động khởi tạo khi load xong
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        initSupabase();
        // Dispatch event để các script khác biết Supabase đã ready
        window.dispatchEvent(new Event('supabase-ready'));
    });
} else {
    initSupabase();
    window.dispatchEvent(new Event('supabase-ready'));
}
