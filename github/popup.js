// 弹窗脚本 - 处理用户配置和状态显示
class PopupManager {
  constructor() {
    this.config = null;
    this.init();
  }

  async init() {
    await this.loadConfig();
    this.setupEventListeners();
    this.checkOllamaStatus();
  }

  async loadConfig() {
    try {
      // 从后台脚本获取配置
      this.config = await chrome.runtime.sendMessage({ type: 'GET_CONFIG' });
      this.populateForm();
    } catch (error) {
      console.error('加载配置失败:', error);
      this.showError('加载配置失败');
    }
  }

  populateForm() {
    if (!this.config) return;
    
    // API配置
    document.getElementById('apiType').value = this.config.apiType || 'ollama';
    document.getElementById('ollamaUrl').value = this.config.ollamaUrl || 'http://localhost:11434';
    document.getElementById('openaiApiKey').value = this.config.openaiApiKey || '';
    document.getElementById('openaiApiUrl').value = this.config.openaiApiUrl || 'https://api.openai.com/v1';
    document.getElementById('customApiUrl').value = this.config.customApiUrl || '';
    document.getElementById('customApiKey').value = this.config.customApiKey || '';
    document.getElementById('customApiHeaders').value = this.config.customApiHeaders || '';
    
    // 模型配置
    document.getElementById('model').value = this.config.model || 'translategemma:4b';
    document.getElementById('customModel').value = this.config.customModel || '';
    
    // 缓存配置
    document.getElementById('enableCache').checked = this.config.enableCache !== false;
    document.getElementById('cacheExpiration').value = this.config.cacheExpiration || 30;
    document.getElementById('maxCacheSize').value = this.config.maxCacheSize || 1000;
    document.getElementById('autoCleanup').checked = this.config.autoCleanup !== false;
    document.getElementById('cleanupInterval').value = this.config.cleanupInterval || 24;
    
    // 翻译设置
    document.getElementById('timeout').value = this.config.timeout || 1000;
    document.getElementById('maxChunkSize').value = this.config.maxChunkSize || 1000;
    
    // 自动翻译设置
    document.getElementById('autoTranslate').checked = this.config.autoTranslate || false;
    document.getElementById('targetLanguage').value = this.config.targetLanguage || 'zh-CN';
    document.getElementById('translationDelay').value = this.config.translationDelay || 3;
    document.getElementById('batchSize').value = this.config.batchSize || 100;
    
    // 设置源语言选择
    if (this.config.sourceLanguages) {
      const sourceSelect = document.getElementById('sourceLanguages');
      Array.from(sourceSelect.options).forEach(option => {
        option.selected = this.config.sourceLanguages.includes(option.value);
      });
    }
    
    // 显示/隐藏相关设置
    this.toggleApiConfig(this.config.apiType || 'ollama');
    this.toggleCacheSettings(this.config.enableCache !== false);
    this.toggleAutoTranslateSettings(this.config.autoTranslate || false);
  }

  setupEventListeners() {
    // 保存配置
    document.getElementById('saveConfig').addEventListener('click', async () => {
      await this.saveConfig();
    });

    // 测试连接
    document.getElementById('testConnection').addEventListener('click', async () => {
      await this.testConnection();
    });

    // 清理缓存
    document.getElementById('clearCache').addEventListener('click', async () => {
      await this.clearCache();
    });

    // 实时状态检查
    document.getElementById('ollamaUrl').addEventListener('input', () => {
      this.debounce(this.checkOllamaStatus.bind(this), 1000)();
    });

    // OpenAI配置变化时检查状态
    document.getElementById('openaiApiKey').addEventListener('input', () => {
      this.debounce(this.checkServiceStatus.bind(this), 1000)();
    });

    // 自定义API配置变化时检查状态
    document.getElementById('customApiUrl').addEventListener('input', () => {
      this.debounce(this.checkServiceStatus.bind(this), 1000)();
    });

    // API类型切换
    document.getElementById('apiType').addEventListener('change', (e) => {
      this.toggleApiConfig(e.target.value);
    });

    // 缓存开关
    document.getElementById('enableCache').addEventListener('change', (e) => {
      this.toggleCacheSettings(e.target.checked);
    });

    // 自动翻译开关
    document.getElementById('autoTranslate').addEventListener('change', (e) => {
      this.toggleAutoTranslateSettings(e.target.checked);
    });

    // 表单验证
    this.setupFormValidation();
  }

  toggleApiConfig(apiType) {
    // 隐藏所有API配置
    document.getElementById('ollamaConfig').style.display = 'none';
    document.getElementById('openaiConfig').style.display = 'none';
    document.getElementById('customConfig').style.display = 'none';
    
    // 显示对应的API配置
    switch (apiType) {
      case 'ollama':
        document.getElementById('ollamaConfig').style.display = 'block';
        break;
      case 'openai':
        document.getElementById('openaiConfig').style.display = 'block';
        break;
      case 'custom':
        document.getElementById('customConfig').style.display = 'block';
        break;
    }
  }

  toggleCacheSettings(enabled) {
    const cacheSettings = document.getElementById('cacheSettings');
    if (cacheSettings) {
      cacheSettings.style.display = enabled ? 'block' : 'none';
    }
  }

  setupFormValidation() {
    const inputs = document.querySelectorAll('input, select');
    inputs.forEach(input => {
      input.addEventListener('blur', () => {
        this.validateInput(input);
      });

      input.addEventListener('input', () => {
        this.clearInputError(input);
      });
    });
  }

  validateInput(input) {
    const value = input.value.trim();
    let isValid = true;
    let errorMessage = '';

    switch (input.id) {
      case 'ollamaUrl':
        if (!value) {
          isValid = false;
          errorMessage = 'Ollama服务地址不能为空';
        } else if (!this.isValidUrl(value)) {
          isValid = false;
          errorMessage = '请输入有效的URL地址';
        }
        break;

      case 'timeout':
        const timeout = parseInt(value);
        if (isNaN(timeout) || timeout < 30 || timeout > 1000) {
          isValid = false;
          errorMessage = '超时时间必须在30-1000秒之间';
        }
        break;

      case 'maxChunkSize':
        const chunkSize = parseInt(value);
        if (isNaN(chunkSize) || chunkSize < 500 || chunkSize > 2000) {
          isValid = false;
          errorMessage = '文本块大小必须在500-2000字符之间';
        }
        break;

      case 'translationDelay':
        const delay = parseInt(value);
        if (isNaN(delay) || delay < 1 || delay > 10) {
          isValid = false;
          errorMessage = '翻译延迟必须在1-10秒之间';
        }
        break;

      case 'batchSize':
        const batchSize = parseInt(value);
        if (isNaN(batchSize) || batchSize < 10 || batchSize > 500) {
          isValid = false;
          errorMessage = '批量翻译数量必须在10-500之间';
        }
        break;
    }

    if (!isValid) {
      this.showInputError(input, errorMessage);
    }

    return isValid;
  }

  toggleAutoTranslateSettings(enabled) {
    const settings = [
      'autoTranslateSettings',
      'sourceLanguageSettings', 
      'autoTranslateDelay',
      'batchSizeSettings'
    ];
    
    settings.forEach(settingId => {
      const element = document.getElementById(settingId);
      if (element) {
        element.style.display = enabled ? 'block' : 'none';
      }
    });
  }

  isValidUrl(string) {
    try {
      new URL(string);
      return true;
    } catch (_) {
      return false;
    }
  }

  showInputError(input, message) {
    const formGroup = input.closest('.form-group');
    let errorElement = formGroup.querySelector('.input-error');
    
    if (!errorElement) {
      errorElement = document.createElement('div');
      errorElement.className = 'input-error';
      errorElement.style.cssText = `
        color: #dc3545;
        font-size: 12px;
        margin-top: 4px;
        padding: 4px 0;
      `;
      formGroup.appendChild(errorElement);
    }
    
    errorElement.textContent = message;
    input.style.borderColor = '#dc3545';
  }

  clearInputError(input) {
    const formGroup = input.closest('.form-group');
    const errorElement = formGroup.querySelector('.input-error');
    
    if (errorElement) {
      errorElement.remove();
    }
    
    input.style.borderColor = '#e9ecef';
  }

  async saveConfig() {
    // 验证所有输入
    const inputs = document.querySelectorAll('input, select, textarea');
    let isValid = true;
    
    for (const input of inputs) {
      if (!this.validateInput(input)) {
        isValid = false;
      }
    }

    if (!isValid) {
      this.showError('请修正表单中的错误');
      return;
    }

    // 收集表单数据
    const newConfig = {
      // API配置
      apiType: document.getElementById('apiType').value,
      ollamaUrl: document.getElementById('ollamaUrl').value.trim(),
      openaiApiKey: document.getElementById('openaiApiKey').value.trim(),
      openaiApiUrl: document.getElementById('openaiApiUrl').value.trim(),
      customApiUrl: document.getElementById('customApiUrl').value.trim(),
      customApiKey: document.getElementById('customApiKey').value.trim(),
      customApiHeaders: document.getElementById('customApiHeaders').value.trim(),
      
      // 模型配置
      model: document.getElementById('model').value,
      customModel: document.getElementById('customModel').value.trim(),
      
      // 缓存配置
      enableCache: document.getElementById('enableCache').checked,
      cacheExpiration: parseInt(document.getElementById('cacheExpiration').value),
      maxCacheSize: parseInt(document.getElementById('maxCacheSize').value),
      autoCleanup: document.getElementById('autoCleanup').checked,
      cleanupInterval: parseInt(document.getElementById('cleanupInterval').value),
      
      // 翻译设置
      timeout: parseInt(document.getElementById('timeout').value),
      maxChunkSize: parseInt(document.getElementById('maxChunkSize').value),
      
      // 自动翻译设置
      autoTranslate: document.getElementById('autoTranslate').checked,
      targetLanguage: document.getElementById('targetLanguage').value,
      translationDelay: parseInt(document.getElementById('translationDelay').value),
      batchSize: parseInt(document.getElementById('batchSize').value)
    };
    
    // 获取选中的源语言
    const sourceSelect = document.getElementById('sourceLanguages');
    const selectedLanguages = Array.from(sourceSelect.selectedOptions).map(option => option.value);
    newConfig.sourceLanguages = selectedLanguages;

    // 保存原始按钮文本状态
    const saveButton = document.getElementById('saveConfig');
    const originalText = saveButton.innerHTML;

    try {
      // 显示加载状态
      saveButton.innerHTML = '<span class="btn-icon">⏳</span>保存中...';
      saveButton.disabled = true;

      // 保存配置
      await chrome.runtime.sendMessage({
        type: 'SAVE_CONFIG',
        config: newConfig
      });

      this.config = newConfig;
      this.showSuccess('配置已保存');

      // 重新检查状态
      await this.checkServiceStatus();

    } catch (error) {
      console.error('保存配置失败:', error);
      this.showError('保存配置失败，请重试');
    } finally {
      // 恢复按钮状态
      saveButton.innerHTML = originalText;
      saveButton.disabled = false;
    }
  }

  async testConnection() {
    const testButton = document.getElementById('testConnection');
    const originalText = testButton.innerHTML;
    
    try {
      // 显示加载状态
      testButton.innerHTML = '<span class="btn-icon">⏳</span>测试中...';
      testButton.disabled = true;

      // 获取当前配置
      const ollamaUrl = document.getElementById('ollamaUrl').value.trim();
      const model = document.getElementById('model').value;

      if (!ollamaUrl) {
        this.showError('请先填写Ollama服务地址');
        // 恢复按钮状态
        testButton.innerHTML = originalText;
        testButton.disabled = false;
        return;
      }

      // 测试连接
      const result = await this.checkOllamaConnection(ollamaUrl, model);
      
      if (result.success) {
        this.showSuccess(`连接成功！模型 ${model} 可用`);
        this.updateStatus('connected', '已连接');
      } else {
        this.showError(`连接失败: ${result.error}`);
        this.updateStatus('error', '连接失败');
      }

    } catch (error) {
      console.error('连接测试失败:', error);
      this.showError('连接测试失败，请检查网络和服务状态');
      this.updateStatus('error', '连接失败');
    } finally {
      // 恢复按钮状态
      testButton.innerHTML = originalText;
      testButton.disabled = false;
    }
  }

  async checkOllamaConnection(ollamaUrl, model) {
    try {
      // 测试基础连接
      const response = await fetch(`${ollamaUrl}/api/tags`, {
        method: 'GET',
        timeout: 5000
      });

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP ${response.status}: ${response.statusText}`
        };
      }

      const data = await response.json();
      
      // 检查模型是否存在
      if (data.models && Array.isArray(data.models)) {
        const modelExists = data.models.some(m => m.name && m.name.includes(model));
        
        if (!modelExists) {
          return {
            success: false,
            error: `模型 "${model}" 未找到，请确保已安装该模型`
          };
        }
      }

      return { success: true };

    } catch (error) {
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        return {
          success: false,
          error: '无法连接到Ollama服务，请检查服务是否启动'
        };
      }
      
      return {
        success: false,
        error: error.message
      };
    }
  }

  async checkServiceStatus() {
    const apiType = document.getElementById('apiType').value;
    
    try {
      this.updateStatus('checking', '检测中...');
      
      let result;
      switch (apiType) {
        case 'ollama':
          result = await this.checkOllamaServiceStatus();
          break;
        case 'openai':
          result = await this.checkOpenAIServiceStatus();
          break;
        case 'custom':
          result = await this.checkCustomServiceStatus();
          break;
        default:
          this.updateStatus('error', '未知的API类型');
          return;
      }
      
      if (result.success) {
        this.updateStatus('connected', result.message);
      } else {
        this.updateStatus('error', result.message);
      }

    } catch (error) {
      console.error('服务状态检查失败:', error);
      this.updateStatus('error', '检测失败');
    }
  }

  async checkOllamaServiceStatus() {
    const ollamaUrl = document.getElementById('ollamaUrl').value.trim();
    const model = document.getElementById('customModel').value || document.getElementById('model').value;

    if (!ollamaUrl) {
      return { success: false, message: 'Ollama服务地址未配置' };
    }

    const result = await this.checkOllamaConnection(ollamaUrl, model);
    if (result.success) {
      return { success: true, message: `Ollama服务正常，模型 ${model} 可用` };
    } else {
      return { success: false, message: result.error };
    }
  }

  async checkOpenAIServiceStatus() {
    const apiKey = document.getElementById('openaiApiKey').value.trim();
    const apiUrl = document.getElementById('openaiApiUrl').value.trim();
    const model = document.getElementById('customModel').value || 'gpt-3.5-turbo';

    if (!apiKey) {
      return { success: false, message: 'OpenAI API密钥未配置' };
    }

    try {
      const response = await fetch(`${apiUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(5000)
      });

      if (!response.ok) {
        return { success: false, message: `OpenAI API错误: ${response.status}` };
      }

      return { success: true, message: `OpenAI服务正常，API密钥有效` };

    } catch (error) {
      if (error.name === 'AbortError') {
        return { success: false, message: 'OpenAI服务连接超时' };
      }
      return { success: false, message: '无法连接到OpenAI服务' };
    }
  }

  async checkCustomServiceStatus() {
    const apiUrl = document.getElementById('customApiUrl').value.trim();
    const apiKey = document.getElementById('customApiKey').value.trim();

    if (!apiUrl) {
      return { success: false, message: '自定义API地址未配置' };
    }

    try {
      // 尝试简单的GET请求来检查服务可用性
      const headers = {
        'Content-Type': 'application/json'
      };
      
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: headers,
        signal: AbortSignal.timeout(5000)
      });

      // 对于自定义API，只要能够连接就认为基本可用
      return { success: true, message: '自定义API服务可连接' };

    } catch (error) {
      if (error.name === 'AbortError') {
        return { success: false, message: '自定义API服务连接超时' };
      }
      return { success: false, message: '无法连接到自定义API服务' };
    }
  }

  async checkOllamaStatus() {
    const apiType = document.getElementById('apiType').value;
    if (apiType === 'ollama') {
      await this.checkServiceStatus();
    }
  }

  async clearCache() {
    const clearButton = document.getElementById('clearCache');
    const originalText = clearButton.innerHTML;
    
    try {
      // 显示加载状态
      clearButton.innerHTML = '<span class="btn-icon">⏳</span>清理中...';
      clearButton.disabled = true;

      // 获取缓存统计
      const stats = await chrome.runtime.sendMessage({ type: 'GET_CACHE_STATS' });
      
      if (stats.cacheSize === 0 && stats.pageAccessCount === 0) {
        this.showSuccess('缓存已经为空');
        return;
      }

      // 确认清理
      const confirmed = confirm(`确定要清理缓存吗？\n\n当前缓存：${stats.cacheSize} 条翻译记录\n页面访问记录：${stats.pageAccessCount} 条\n最旧缓存：${stats.oldestCache || '无'}\n最旧访问：${stats.oldestAccess || '无'}`);
      
      if (!confirmed) {
        return;
      }

      // 清理缓存
      await chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' });
      
      this.showSuccess(`缓存清理完成！已清理 ${stats.cacheSize} 条翻译记录和 ${stats.pageAccessCount} 条页面访问记录`);

    } catch (error) {
      console.error('清理缓存失败:', error);
      this.showError('清理缓存失败，请重试');
    } finally {
      // 恢复按钮状态
      clearButton.innerHTML = originalText;
      clearButton.disabled = false;
    }
  }

  updateStatus(status, text) {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    
    // 清除所有状态类
    statusDot.classList.remove('connected', 'error');
    
    // 添加新状态
    switch (status) {
      case 'connected':
        statusDot.classList.add('connected');
        break;
      case 'error':
        statusDot.classList.add('error');
        break;
    }
    
    statusText.textContent = text;
  }

  showSuccess(message) {
    this.showMessage(message, 'success');
  }

  showError(message) {
    this.showMessage(message, 'error');
  }

  showMessage(message, type) {
    // 移除现有的消息
    const existingMessage = document.querySelector('.success-message, .error-message');
    if (existingMessage) {
      existingMessage.remove();
    }

    // 创建新消息
    const messageDiv = document.createElement('div');
    messageDiv.className = type === 'success' ? 'success-message' : 'error-message';
    messageDiv.textContent = message;

    // 插入到配置区域之前
    const configSection = document.querySelector('.config-section');
    configSection.parentNode.insertBefore(messageDiv, configSection);

    // 3秒后自动移除
    setTimeout(() => {
      if (messageDiv.parentNode) {
        messageDiv.remove();
      }
    }, 3000);
  }

  // 防抖函数
  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }
}

// 初始化弹窗管理器
document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});