// 后台服务脚本 - 处理多种AI API调用和缓存管理
class TranslationService {
  constructor() {
    this.defaultConfig = {
      // API配置
      apiType: 'ollama', // ollama, openai, custom
      ollamaUrl: 'http://localhost:11434',
      openaiApiKey: '',
      openaiApiUrl: 'https://api.openai.com/v1',
      customApiUrl: '',
      customApiKey: '',
      customApiHeaders: '',
      
      // 模型配置
      model: 'translategemma:4b',
      customModel: '',
      
      // 翻译设置
      timeout: 1000,
      maxChunkSize: 1000,
      contextWindow: 2000,
      
      // 缓存设置
      enableCache: true,
      cacheExpiration: 30, // 缓存过期天数
      maxCacheSize: 1000, // 最大缓存条目数
      
      // 存储管理
      autoCleanup: true,
      cleanupInterval: 24, // 清理间隔小时数
      
      // 自动翻译设置
      autoTranslate: false,
      targetLanguage: 'zh-CN',
      sourceLanguages: ['en', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'ar'],
      translationDelay: 3,
      batchSize: 100
    };
    
    this.cache = new Map();
    this.pageAccessTracker = new Map();
    this.init();
  }

  async init() {
    // 先清除可能存在的旧菜单项
    try {
      await chrome.contextMenus.removeAll();
      console.log('已清除旧的右键菜单项');
    } catch (error) {
      console.log('清除菜单项时出错（可能是首次安装）:', error);
    }

    // 创建右键菜单
    chrome.contextMenus.create({
      id: 'translate-selection',
      title: 'AI智能翻译',
      contexts: ['selection']
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('创建右键菜单失败:', chrome.runtime.lastError);
      } else {
        console.log('右键菜单创建成功');
      }
    });

    // 监听右键菜单点击
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      if (info.menuItemId === 'translate-selection') {
        this.handleTranslationRequest(tab, info.selectionText);
      }
    });

    // 监听来自内容脚本的消息
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'TRANSLATE_TEXT') {
        this.handleTranslationRequest(sender.tab, message.text, message.context)
          .then(result => sendResponse(result))
          .catch(error => sendResponse({ error: error.message }));
        return true; 
      }
      
      if (message.type === 'GET_CONFIG') {
        this.getConfig().then(config => sendResponse(config));
        return true;
      }
      
      if (message.type === 'SAVE_CONFIG') {
        this.saveConfig(message.config).then(() => sendResponse({ success: true }));
        return true;
      }
      
      if (message.type === 'DETECT_LANGUAGE') {
        this.detectPageLanguage(message.text)
          .then(result => sendResponse(result))
          .catch(error => sendResponse({ error: error.message }));
        return true;
      }
      
      if (message.type === 'CHECK_AUTO_TRANSLATE') {
        this.shouldAutoTranslate(message.detectedLanguage)
          .then(result => sendResponse(result))
          .catch(error => sendResponse({ error: error.message }));
        return true;
      }
      
      if (message.type === 'CLEAR_CACHE') {
        this.clearCache().then(() => sendResponse({ success: true }));
        return true;
      }
      
      if (message.type === 'GET_CACHE_STATS') {
        this.getCacheStats().then(stats => sendResponse(stats));
        return true;
      }
    });

    // 设置定时清理任务
    this.setupCleanupAlarms();
    
    // 初始化缓存
    this.loadCacheFromStorage();
  }

  setupCleanupAlarms() {
    // 创建定期清理任务
    chrome.alarms.create('cleanupExpiredCache', {
      delayInMinutes: 60, // 1小时后首次执行
      periodInMinutes: 60 * this.defaultConfig.cleanupInterval // 按配置间隔执行
    });

    // 监听闹钟事件
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === 'cleanupExpiredCache') {
        this.performCacheCleanup();
      }
    });
  }

  async loadCacheFromStorage() {
    try {
      const result = await chrome.storage.local.get(['translationCache', 'pageAccessTracker']);
      if (result.translationCache) {
        this.cache = new Map(result.translationCache);
      }
      if (result.pageAccessTracker) {
        this.pageAccessTracker = new Map(result.pageAccessTracker);
      }
      console.log('从存储加载缓存:', this.cache.size, '条记录');
    } catch (error) {
      console.error('加载缓存失败:', error);
    }
  }

  async saveCacheToStorage() {
    try {
      await chrome.storage.local.set({
        translationCache: Array.from(this.cache.entries()),
        pageAccessTracker: Array.from(this.pageAccessTracker.entries())
      });
    } catch (error) {
      console.error('保存缓存失败:', error);
    }
  }

  async getConfig() {
    const result = await chrome.storage.sync.get(['ollamaConfig']);
    return result.ollamaConfig || this.defaultConfig;
  }

  async saveConfig(config) {
    await chrome.storage.sync.set({ ollamaConfig: config });
  }

  async handleTranslationRequest(tab, text, context = '', pageUrl = '') {
    try {
      console.log('开始翻译请求，文本长度:', text.length);
      const config = await this.getConfig();
      console.log('当前配置:', config);
      
      // 验证配置
      this.validateConfig(config);
      
      // 检查缓存
      if (config.enableCache && pageUrl) {
        const cacheKey = this.generateCacheKey(pageUrl, text, context);
        const cachedResult = await this.getCachedTranslation(cacheKey);
        if (cachedResult) {
          console.log('使用缓存的翻译结果');
          this.updatePageAccess(pageUrl);
          return {
            success: true,
            translatedText: cachedResult,
            originalText: text,
            fromCache: true
          };
        }
      }
      
      // 分批处理长文本
      const chunks = this.splitTextIntoChunks(text, config.maxChunkSize);
      console.log(`文本被分割成 ${chunks.length} 块`);
      const translatedChunks = [];
      
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkContext = this.buildContext(context, translatedChunks, i);
        
        console.log(`处理第 ${i + 1} 块，长度: ${chunk.length}`);
        const translatedChunk = await this.translateChunk(chunk, chunkContext, config);
        translatedChunks.push(translatedChunk);
        
        // 发送进度更新
        chrome.tabs.sendMessage(tab.id, {
          type: 'TRANSLATION_PROGRESS',
          progress: ((i + 1) / chunks.length) * 100,
          currentChunk: i + 1,
          totalChunks: chunks.length
        });
      }
      
      const translatedText = translatedChunks.join('\n');
      
      // 缓存翻译结果
      if (config.enableCache && pageUrl) {
        const cacheKey = this.generateCacheKey(pageUrl, text, context);
        await this.cacheTranslation(cacheKey, translatedText);
        this.updatePageAccess(pageUrl);
      }
      
      return {
        success: true,
        translatedText: translatedText,
        originalText: text,
        fromCache: false
      };
      
    } catch (error) {
      console.error('翻译错误:', error);
      return {
        success: false,
        error: error.message || '未知错误'
      };
    }
  }

  validateConfig(config) {
    switch (config.apiType) {
      case 'ollama':
        if (!config.ollamaUrl) {
          throw new Error('Ollama服务地址未配置');
        }
        break;
      case 'openai':
        if (!config.openaiApiKey) {
          throw new Error('OpenAI API密钥未配置');
        }
        if (!config.openaiApiUrl) {
          throw new Error('OpenAI API地址未配置');
        }
        break;
      case 'custom':
        if (!config.customApiUrl) {
          throw new Error('自定义API地址未配置');
        }
        break;
      default:
        throw new Error('未知的API类型');
    }
    
    if (!config.model && !config.customModel) {
      throw new Error('翻译模型未配置');
    }
  }

  generateCacheKey(pageUrl, text, context) {
    const url = new URL(pageUrl);
    const pageKey = `${url.hostname}${url.pathname}`;
    const contentHash = this.hashText(`${text}_${context}`);
    return `${pageKey}_${contentHash}`;
  }

  hashText(text) {
    let hash = 0;
    if (text.length === 0) return hash;
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }

  async getCachedTranslation(cacheKey) {
    if (!this.cache.has(cacheKey)) {
      return null;
    }
    
    const cachedItem = this.cache.get(cacheKey);
    const now = Date.now();
    const expirationTime = cachedItem.timestamp + (cachedItem.expirationDays * 24 * 60 * 60 * 1000);
    
    if (now > expirationTime) {
      this.cache.delete(cacheKey);
      return null;
    }
    
    return cachedItem.translation;
  }

  async cacheTranslation(cacheKey, translation) {
    const config = await this.getConfig();
    
    // 检查缓存大小限制
    if (this.cache.size >= config.maxCacheSize) {
      // 删除最旧的缓存项
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    
    this.cache.set(cacheKey, {
      translation: translation,
      timestamp: Date.now(),
      expirationDays: config.cacheExpiration
    });
    
    // 异步保存到存储
    this.saveCacheToStorage();
  }

  updatePageAccess(pageUrl) {
    const url = new URL(pageUrl);
    const pageKey = `${url.hostname}${url.pathname}`;
    this.pageAccessTracker.set(pageKey, Date.now());
    
    // 异步保存访问记录
    this.saveCacheToStorage();
  }

  async performCacheCleanup() {
    console.log('开始清理过期缓存...');
    
    const now = Date.now();
    const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
    let cleanedCount = 0;
    
    // 清理过期缓存
    for (const [key, item] of this.cache.entries()) {
      const expirationTime = item.timestamp + (item.expirationDays * 24 * 60 * 60 * 1000);
      if (now > expirationTime) {
        this.cache.delete(key);
        cleanedCount++;
      }
    }
    
    // 清理30天未访问的页面记录
    for (const [pageKey, lastAccess] of this.pageAccessTracker.entries()) {
      if (lastAccess < thirtyDaysAgo) {
        this.pageAccessTracker.delete(pageKey);
        cleanedCount++;
        
        // 同时清理该页面的所有缓存
        for (const [cacheKey, item] of this.cache.entries()) {
          if (cacheKey.startsWith(pageKey)) {
            this.cache.delete(cacheKey);
          }
        }
      }
    }
    
    console.log(`清理完成，删除了 ${cleanedCount} 条过期记录`);
    
    // 保存清理后的数据
    await this.saveCacheToStorage();
  }

  async clearCache() {
    this.cache.clear();
    this.pageAccessTracker.clear();
    await this.saveCacheToStorage();
    console.log('缓存已清空');
  }

  async getCacheStats() {
    return {
      cacheSize: this.cache.size,
      pageAccessCount: this.pageAccessTracker.size,
      oldestCache: this.getOldestCacheDate(),
      oldestAccess: this.getOldestAccessDate()
    };
  }

  getOldestCacheDate() {
    if (this.cache.size === 0) return null;
    let oldest = Date.now();
    for (const item of this.cache.values()) {
      if (item.timestamp < oldest) {
        oldest = item.timestamp;
      }
    }
    return new Date(oldest).toISOString();
  }

  getOldestAccessDate() {
    if (this.pageAccessTracker.size === 0) return null;
    let oldest = Date.now();
    for (const timestamp of this.pageAccessTracker.values()) {
      if (timestamp < oldest) {
        oldest = timestamp;
      }
    }
    return new Date(oldest).toISOString();
  }

  splitTextIntoChunks(text, maxChunkSize) {
    const chunks = [];
    
    // 使用正则表达式匹配句子并保留分隔符
    const sentenceRegex = /[^.!?。！？]+[.!?。！？]+/g;
    const matches = text.match(sentenceRegex);
    
    // 如果没有匹配到句子（可能缺少标点），或者剩余文本
    let remainingText = text;
    if (matches) {
      // 从剩余文本中移除已匹配的句子
      matches.forEach(match => {
        remainingText = remainingText.replace(match, '');
      });
    }
    
    // 合并匹配的句子和剩余文本
    const sentences = [];
    if (matches) {
      sentences.push(...matches);
    }
    if (remainingText.trim()) {
      sentences.push(remainingText.trim());
    }
    
    let currentChunk = '';
    
    for (const sentence of sentences) {
      const trimmedSentence = sentence.trim();
      if (trimmedSentence.length === 0) continue;
      
      if (currentChunk.length + trimmedSentence.length <= maxChunkSize) {
        currentChunk += trimmedSentence + ' ';
      } else {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
        }
        currentChunk = trimmedSentence + ' ';
      }
    }
    
    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }
    
    return chunks.length > 0 ? chunks : [text];
  }

  buildContext(originalContext, translatedChunks, currentIndex) {
    let context = originalContext || '';
    
    // 添加上下文的已翻译部分
    if (currentIndex > 0) {
      const previousChunks = translatedChunks.slice(Math.max(0, currentIndex - 2), currentIndex);
      context += '\n前文翻译:\n' + previousChunks.join('\n');
    }
    
    return context;
  }

  async translateChunk(text, context, config) {
    const prompt = this.buildTranslationPrompt(text, context);
    
    console.log('翻译请求参数:', {
      apiType: config.apiType,
      model: config.model || config.customModel,
      promptLength: prompt.length,
      textLength: text.length,
      contextLength: context.length
    });
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeout * 1000);
    
    try {
      const model = config.customModel || config.model;
      let response;
      
      switch (config.apiType) {
        case 'ollama':
          response = await this.callOllamaAPI(config.ollamaUrl, model, prompt, controller.signal);
          break;
        case 'openai':
          response = await this.callOpenAIAPI(config.openaiApiUrl, config.openaiApiKey, model, prompt, controller.signal);
          break;
        case 'custom':
          response = await this.callCustomAPI(config.customApiUrl, config.customApiKey, config.customApiHeaders, model, prompt, controller.signal);
          break;
        default:
          throw new Error(`不支持的API类型: ${config.apiType}`);
      }
      
      clearTimeout(timeoutId);
      return response;
      
    } catch (error) {
      clearTimeout(timeoutId);
      console.error('翻译请求失败:', error);
      
      if (error.name === 'AbortError') {
        throw new Error('翻译请求超时，请检查服务是否正常运行');
      }
      
      if (error.message.includes('fetch')) {
        throw new Error(`网络连接失败: ${error.message}。请检查服务是否启动，地址是否正确`);
      }
      
      throw error;
    }
  }

  async callOllamaAPI(ollamaUrl, model, prompt, signal) {
    const requestBody = {
      model: model,
      prompt: prompt,
      stream: false,
      options: {
        temperature: 0.3,
        top_p: 0.9
      }
    };
    
    console.log('发送请求到Ollama:', `${ollamaUrl}/api/generate`);
    
    const response = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      signal: signal
    });
    
    console.log('Ollama响应状态:', response.status, response.statusText);
    
    if (!response.ok) {
      throw new Error(`Ollama API 错误: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log('Ollama响应:', data);
    
    if (data.message && data.message.content) {
      return this.extractTranslation(data.message.content);
    } else if (data.response) {
      return this.extractTranslation(data.response);
    } else {
      throw new Error('无法从响应中提取翻译结果');
    }
  }

  async callOpenAIAPI(apiUrl, apiKey, model, prompt, signal) {
    const requestBody = {
      model: model,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 2000,
      stream: false
    };
    
    console.log('发送请求到OpenAI:', `${apiUrl}/chat/completions`);
    
    const response = await fetch(`${apiUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(requestBody),
      signal: signal
    });
    
    console.log('OpenAI响应状态:', response.status, response.statusText);
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: { message: '未知错误' } }));
      throw new Error(`OpenAI API 错误: ${response.status} ${errorData.error?.message || response.statusText}`);
    }
    
    const data = await response.json();
    console.log('OpenAI响应:', data);
    
    if (data.choices && data.choices[0] && data.choices[0].message) {
      return this.extractTranslation(data.choices[0].message.content);
    } else {
      throw new Error('无法从响应中提取翻译结果');
    }
  }

  async callCustomAPI(apiUrl, apiKey, customHeaders, model, prompt, signal) {
    // 支持自定义API格式，默认使用OpenAI格式
    let headers = {
      'Content-Type': 'application/json'
    };
    
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    
    // 解析自定义请求头
    if (customHeaders) {
      try {
        const customHeadersObj = JSON.parse(customHeaders);
        headers = { ...headers, ...customHeadersObj };
      } catch (error) {
        console.warn('自定义请求头解析失败，使用默认请求头:', error);
      }
    }
    
    // 默认使用OpenAI格式，用户可以自定义请求体格式
    const requestBody = {
      model: model,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 2000,
      stream: false
    };
    
    console.log('发送请求到自定义API:', apiUrl);
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(requestBody),
      signal: signal
    });
    
    console.log('自定义API响应状态:', response.status, response.statusText);
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: { message: '未知错误' } }));
      throw new Error(`自定义API 错误: ${response.status} ${errorData.error?.message || response.statusText}`);
    }
    
    const data = await response.json();
    console.log('自定义API响应:', data);
    
    // 尝试从不同的响应格式中提取翻译结果
    if (data.choices && data.choices[0] && data.choices[0].message) {
      return this.extractTranslation(data.choices[0].message.content);
    } else if (data.response) {
      return this.extractTranslation(data.response);
    } else if (data.result) {
      return this.extractTranslation(data.result);
    } else {
      // 如果无法识别格式，返回整个响应的字符串表示
      return this.extractTranslation(JSON.stringify(data));
    }
  }

  buildTranslationPrompt(text, context) {
    return `你是一位专业的翻译专家，请将以下英文文本翻译成中文。要求：
1. 准确理解专业术语和上下文语境
2. 保持原文的格式和结构
3. 确保译文自然流畅
4. 所有英文内容都必须翻译成中文

上下文信息：
${context}

需要翻译的文本：
${text}

请只返回翻译结果，不要添加任何解释或注释。`;
  }

  extractTranslation(response) {
    // 清理响应，提取纯翻译文本
    let translation = response.trim();
    
    // 移除可能的解释性文字
    const patterns = [
      /^翻译[：:]/,
      /^译文[：:]/,
      /^翻译结果[：:]/,
      /^translated[：:]/i
    ];
    
    for (const pattern of patterns) {
      translation = translation.replace(pattern, '');
    }
    
    return translation.trim();
  }

  // 语言检测功能 - 使用AI进行智能判断
  async detectPageLanguage(text) {
    try {
      console.log('使用AI进行语言检测，文本长度:', text.length);
      
      // 首先尝试简单的规则检测作为快速判断
      const quickDetection = this.quickLanguageDetection(text);
      if (quickDetection.confidence > 0.8) {
        console.log('快速检测成功:', quickDetection);
        return quickDetection;
      }
      
      // 如果快速检测不够确定，使用AI进行更准确的判断
      const config = await this.getConfig();
      
      const prompt = `请准确判断以下文本的语言。请只返回语言代码（如en、zh、ja等），不要添加任何解释。

文本内容：
${text.substring(0, 500)} ${text.length > 500 ? '...' : ''}

语言代码：`;

      const requestBody = {
        model: config.model,
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.1,
          top_p: 0.9
        }
      };
      
      console.log('发送AI语言检测请求');
      const response = await fetch(`${config.ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(10000) // 10秒超时
      });
      
      if (!response.ok) {
        throw new Error(`AI语言检测失败: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      let detectedLanguage = 'unknown';
      
      if (data.response) {
        detectedLanguage = data.response.trim().toLowerCase();
      } else if (data.message && data.message.content) {
        detectedLanguage = data.message.content.trim().toLowerCase();
      }
      
      // 验证返回的语言代码是否有效
      const validLanguages = ['en', 'zh', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'ar', 'it', 'pt'];
      if (!validLanguages.includes(detectedLanguage)) {
        console.log('AI返回了无效的语言代码，使用备用检测:', detectedLanguage);
        return quickDetection; // 返回备用检测结果
      }
      
      console.log('AI语言检测结果:', detectedLanguage);
      return { 
        language: detectedLanguage, 
        confidence: 0.95,
        method: 'ai' 
      };
      
    } catch (error) {
      console.error('AI语言检测失败，使用备用检测:', error);
      // 如果AI检测失败，返回备用检测结果
      return this.quickLanguageDetection(text);
    }
  }

  // 快速语言检测（备用方法）
  quickLanguageDetection(text) {
    try {
      // 中文检测
      if (/[\u4e00-\u9fff]/.test(text)) {
        return { language: 'zh', confidence: 0.9, method: 'quick' };
      }
      
      // 日文检测
      if (/[\u3040-\u309f\u30a0-\u30ff]/.test(text)) {
        return { language: 'ja', confidence: 0.9, method: 'quick' };
      }
      
      // 韩文检测
      if (/[\uac00-\ud7af]/.test(text)) {
        return { language: 'ko', confidence: 0.9, method: 'quick' };
      }
      
      // 阿拉伯文检测
      if (/[\u0600-\u06ff]/.test(text)) {
        return { language: 'ar', confidence: 0.9, method: 'quick' };
      }
      
      // 俄文检测
      if (/[\u0400-\u04ff]/.test(text)) {
        return { language: 'ru', confidence: 0.9, method: 'quick' };
      }
      
      // 基于常见英文单词检测
      const englishWords = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were'];
      const englishScore = englishWords.filter(word => 
        text.toLowerCase().includes(word)
      ).length;
      
      if (englishScore > 3) {
        return { language: 'en', confidence: 0.8, method: 'quick' };
      }
      
      // 基于常见法文单词检测
      const frenchWords = ['le', 'la', 'les', 'de', 'des', 'un', 'une', 'et', 'ou', 'mais', 'que', 'qui'];
      const frenchScore = frenchWords.filter(word => 
        text.toLowerCase().includes(word)
      ).length;
      
      if (frenchScore > 2) {
        return { language: 'fr', confidence: 0.8, method: 'quick' };
      }
      
      // 基于常见德文单词检测
      const germanWords = ['der', 'die', 'das', 'den', 'dem', 'und', 'oder', 'aber', 'mit', 'für'];
      const germanScore = germanWords.filter(word => 
        text.toLowerCase().includes(word)
      ).length;
      
      if (germanScore > 2) {
        return { language: 'de', confidence: 0.8, method: 'quick' };
      }
      
      // 基于常见西班牙文单词检测
      const spanishWords = ['el', 'la', 'los', 'las', 'de', 'del', 'y', 'o', 'pero', 'que', 'con'];
      const spanishScore = spanishWords.filter(word => 
        text.toLowerCase().includes(word)
      ).length;
      
      if (spanishScore > 2) {
        return { language: 'es', confidence: 0.8, method: 'quick' };
      }
      
      // 默认返回未知
      return { language: 'unknown', confidence: 0.1, method: 'quick' };
      
    } catch (error) {
      console.error('备用语言检测失败:', error);
      return { language: 'unknown', confidence: 0, method: 'quick' };
    }
  }

  // 判断是否应该自动翻译
  async shouldAutoTranslate(detectedLanguage) {
    try {
      const config = await this.getConfig();
      
      // 检查是否启用了自动翻译
      if (!config.autoTranslate) {
        return { shouldTranslate: false, reason: '自动翻译未启用' };
      }
      
      // 检查检测到的语言是否在源语言列表中
      if (!config.sourceLanguages.includes(detectedLanguage)) {
        return { shouldTranslate: false, reason: '检测到的语言不在自动翻译范围内' };
      }
      
      // 检查是否是目标语言（避免重复翻译）
      if (detectedLanguage === config.targetLanguage) {
        return { shouldTranslate: false, reason: '检测到的语言已经是目标语言' };
      }
      
      // 检查是否是中文变体
      if (detectedLanguage === 'zh' && (config.targetLanguage === 'zh-CN' || config.targetLanguage === 'zh-TW')) {
        return { shouldTranslate: false, reason: '检测到的语言与目标语言相同' };
      }
      
      return { shouldTranslate: true, reason: '满足自动翻译条件' };
      
    } catch (error) {
      console.error('自动翻译判断失败:', error);
      return { shouldTranslate: false, reason: '判断过程出错' };
    }
  }
}

// 初始化服务
new TranslationService();
