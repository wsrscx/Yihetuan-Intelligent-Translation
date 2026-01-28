// 内容脚本 - 处理页面翻译功能
class PageTranslator {
  constructor() {
    this.isTranslating = false;
    this.isFullPageTranslating = false;
    this.originalElements = new Map();
    this.translationCache = new Map();
    this.observer = null;
    this.originalContent = new Map(); // 存储原始内容用于撤销
    this.fullPageButton = null;
    this.autoTranslateEnabled = false;
    this.pageLanguage = null;
    this.autoTranslateTimer = null;
    this.debounceTimer = null;
    this.textDebounceTimer = null;
    this.init();
  }

  init() {
    this.injectStyles();
    this.createTranslationUI();
    this.createFullPageTranslateButton();
    this.setupEventListeners();
    this.setupMutationObserver();
    this.checkAutoTranslation();
  }

  injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .ai-translator-popup {
        position: fixed;
        background: white;
        border: 1px solid #ccc;
        border-radius: 8px;
        padding: 12px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        max-width: 400px;
        min-width: 200px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.4;
      }
      
      .ai-translator-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        padding-bottom: 8px;
        border-bottom: 1px solid #eee;
      }
      
      .ai-translator-title {
        font-weight: 600;
        color: #333;
        font-size: 12px;
      }
      
      .ai-translator-close {
        background: none;
        border: none;
        font-size: 16px;
        cursor: pointer;
        color: #666;
        padding: 0;
        width: 20px;
        height: 20px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      
      .ai-translator-content {
        color: #333;
        margin-bottom: 8px;
      }
      
      .ai-translator-original {
        background: #f8f9fa;
        padding: 8px;
        border-radius: 4px;
        margin-bottom: 8px;
        font-size: 13px;
        color: #666;
        border-left: 3px solid #007acc;
      }
      
      .ai-translator-translated {
        padding: 8px;
        background: #e8f4fd;
        border-radius: 4px;
        border-left: 3px solid #28a745;
      }
      
      .ai-translator-progress {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        color: #666;
        margin-top: 8px;
      }
      
      .ai-translator-progress-bar {
        flex: 1;
        height: 4px;
        background: #e0e0e0;
        border-radius: 2px;
        overflow: hidden;
      }
      
      .ai-translator-progress-fill {
        height: 100%;
        background: #007acc;
        transition: width 0.3s ease;
      }
      
      .ai-translator-error {
        color: #dc3545;
        font-size: 12px;
        padding: 8px;
        background: #f8d7da;
        border-radius: 4px;
        border-left: 3px solid #dc3545;
      }
      
      .ai-translator-selection-highlight {
        background: rgba(0, 122, 204, 0.3) !important;
        cursor: pointer !important;
      }
      
      /* 全文翻译按钮样式 */
      .ai-fullpage-translate-btn {
        position: fixed !important;
        top: 20px !important;
        right: 20px !important;
        z-index: 2147483647 !important;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
        color: white !important;
        border: none !important;
        border-radius: 25px !important;
        padding: 12px 20px !important;
        font-size: 14px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
        box-shadow: 0 4px 16px rgba(102, 126, 234, 0.3) !important;
        transition: all 0.3s ease !important;
        backdrop-filter: blur(10px) !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        min-width: 120px !important;
        justify-content: center !important;
      }
      
      .ai-fullpage-translate-btn:hover {
        transform: translateY(-2px) !important;
        box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4) !important;
      }
      
      .ai-fullpage-translate-btn:active {
        transform: translateY(0) !important;
      }
      
      .ai-fullpage-translate-btn.translating {
        background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%) !important;
        cursor: not-allowed !important;
      }
      
      .ai-fullpage-translate-btn .btn-icon {
        font-size: 16px !important;
      }
      
      .ai-fullpage-translate-btn .btn-text {
        white-space: nowrap !important;
      }
      
      /* 全文翻译状态指示器 */
      .ai-fullpage-status {
        position: fixed !important;
        top: 80px !important;
        right: 20px !important;
        z-index: 2147483646 !important;
        background: rgba(0, 0, 0, 0.8) !important;
        color: white !important;
        padding: 10px 15px !important;
        border-radius: 8px !important;
        font-size: 12px !important;
        backdrop-filter: blur(10px) !important;
        max-width: 250px !important;
        opacity: 0 !important;
        transform: translateY(-10px) !important;
        transition: all 0.3s ease !important;
      }
      
      .ai-fullpage-status.show {
        opacity: 1 !important;
        transform: translateY(0) !important;
      }
      
      .ai-fullpage-status .status-progress {
        margin-top: 8px !important;
        height: 3px !important;
        background: rgba(255, 255, 255, 0.3) !important;
        border-radius: 2px !important;
        overflow: hidden !important;
      }
      
      .ai-fullpage-status .status-progress-bar {
        height: 100% !important;
        background: #667eea !important;
        transition: width 0.3s ease !important;
      }
      
      /* 已翻译的元素标记 */
      .ai-translated-element {
        position: relative !important;
      }
      
      .ai-translated-element::after {
        content: '' !important;
        position: absolute !important;
        bottom: -2px !important;
        left: 0 !important;
        right: 0 !important;
        height: 2px !important;
        background: linear-gradient(90deg, #667eea, #764ba2) !important;
        opacity: 0.6 !important;
        pointer-events: none !important;
      }
      
      /* 自动翻译状态提示 */
      .ai-auto-translate-status {
        position: fixed !important;
        top: 140px !important;
        right: 20px !important;
        z-index: 2147483645 !important;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
        color: white !important;
        padding: 12px 16px !important;
        border-radius: 8px !important;
        font-size: 13px !important;
        box-shadow: 0 4px 16px rgba(102, 126, 234, 0.3) !important;
        max-width: 280px !important;
        opacity: 0 !important;
        transform: translateY(-10px) !important;
        transition: all 0.3s ease !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        backdrop-filter: blur(10px) !important;
      }
      
      .ai-auto-translate-status.show {
        opacity: 1 !important;
        transform: translateY(0) !important;
      }
      
      .ai-auto-translate-status .status-message {
        flex: 1 !important;
        line-height: 1.4 !important;
      }
      
      .ai-auto-translate-status .status-close {
        cursor: pointer !important;
        font-size: 16px !important;
        font-weight: bold !important;
        opacity: 0.8 !important;
        transition: opacity 0.2s ease !important;
        user-select: none !important;
      }
      
      .ai-auto-translate-status .status-close:hover {
        opacity: 1 !important;
      }
      
      /* 自动翻译状态标记 */
      .ai-auto-translated {
        position: relative !important;
      }
      
      .ai-auto-translated::before {
        content: '' !important;
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        height: 3px !important;
        background: linear-gradient(90deg, #667eea, #764ba2) !important;
        opacity: 0.3 !important;
        pointer-events: none !important;
      }
    `;
    
    if (!document.querySelector('#ai-translator-styles')) {
      style.id = 'ai-translator-styles';
      document.head.appendChild(style);
    }
  }

  createTranslationUI() {
    this.popup = document.createElement('div');
    this.popup.className = 'ai-translator-popup';
    this.popup.style.display = 'none';
    
    this.popup.innerHTML = `
      <div class="ai-translator-header">
        <span class="ai-translator-title">AI智能翻译</span>
        <button class="ai-translator-close">×</button>
      </div>
      <div class="ai-translator-content">
        <div class="ai-translator-original" style="display:none;"></div>
        <div class="ai-translator-translated" style="display:none;"></div>
        <div class="ai-translator-progress" style="display:none;">
          <span class="ai-translator-progress-text">翻译中...</span>
          <div class="ai-translator-progress-bar">
            <div class="ai-translator-progress-fill" style="width: 0%"></div>
          </div>
        </div>
        <div class="ai-translator-error" style="display:none;"></div>
      </div>
    `;
    
    document.body.appendChild(this.popup);
    
    // 绑定事件
    this.popup.querySelector('.ai-translator-close').addEventListener('click', () => {
      this.hidePopup();
    });
    
    // 点击外部关闭
    document.addEventListener('click', (e) => {
      if (!this.popup.contains(e.target) && !e.target.classList.contains('ai-translator-selection-highlight')) {
        this.hidePopup();
      }
    });
  }

  createFullPageTranslateButton() {
    // 创建全文翻译按钮
    this.fullPageButton = document.createElement('button');
    this.fullPageButton.className = 'ai-fullpage-translate-btn';
    this.fullPageButton.innerHTML = `
      <span class="btn-icon">🌐</span>
      <span class="btn-text">翻译网页</span>
    `;
    this.fullPageButton.style.display = 'none'; // 初始隐藏
    
    // 添加点击事件
    this.fullPageButton.addEventListener('click', () => {
      this.toggleFullPageTranslation();
    });
    
    document.body.appendChild(this.fullPageButton);
    
    // 延迟显示按钮，避免页面加载时的闪烁
    setTimeout(() => {
      this.fullPageButton.style.display = 'flex';
    }, 1000);
  }

  setupEventListeners() {
    // 监听后台脚本消息
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'TRANSLATION_PROGRESS') {
        this.updateProgress(message.progress, message.currentChunk, message.totalChunks);
      }
    });

    // 监听文本选择
    document.addEventListener('mouseup', (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      if (selectedText.length > 0) {
        this.showSelectionHighlight(selection);
        this.showTranslationButton(e, selectedText);
      } else {
        this.hideSelectionHighlight();
        this.hideTranslationButton();
      }
    });

    // 监听双击
    document.addEventListener('dblclick', (e) => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();
      
      if (selectedText.length > 0) {
        this.translateSelection(selectedText, e);
      }
    });
  }

  setupMutationObserver() {
    // 监听DOM变化，处理动态内容 - 增强版本
    this.observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
          // 处理新增的节点
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.TEXT_NODE) {
              // 文本节点直接处理
              if (node.textContent.trim().length > 10) {
                this.handleNewTextContent(node.textContent, node);
              }
            } else if (node.nodeType === Node.ELEMENT_NODE) {
              // 元素节点需要检查其中的文本
              this.processNewElement(node);
            }
          });
        }
      });
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  showSelectionHighlight(selection) {
    this.hideSelectionHighlight();
    
    for (let i = 0; i < selection.rangeCount; i++) {
      const range = selection.getRangeAt(i);
      const container = range.commonAncestorContainer;
      
      if (container.nodeType === Node.TEXT_NODE) {
        const span = document.createElement('span');
        span.className = 'ai-translator-selection-highlight';
        
        try {
          range.surroundContents(span);
        } catch (e) {
          // 如果无法直接包围内容，创建一个临时容器
          const tempSpan = document.createElement('span');
          tempSpan.className = 'ai-translator-selection-highlight';
          range.surroundContents(tempSpan);
        }
      }
    }
  }

  hideSelectionHighlight() {
    document.querySelectorAll('.ai-translator-selection-highlight').forEach(el => {
      const parent = el.parentNode;
      while (el.firstChild) {
        parent.insertBefore(el.firstChild, el);
      }
      parent.removeChild(el);
    });
  }

  showTranslationButton(event, text) {
    this.hideTranslationButton();
    
    this.translationButton = document.createElement('div');
    this.translationButton.innerHTML = '🌐';
    this.translationButton.style.cssText = `
      position: fixed !important;
      z-index: 2147483647 !important;
      background: #007acc !important;
      color: white !important;
      border: none !important;
      border-radius: 50% !important;
      width: 32px !important;
      height: 32px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      cursor: pointer !important;
      font-size: 16px !important;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3) !important;
      left: ${event.clientX + 10}px !important;
      top: ${event.clientY - 40}px !important;
      pointer-events: auto !important;
      user-select: none !important;
    `;
    
    // 增强点击事件处理
    this.translationButton.addEventListener('click', (e) => {
      console.log('翻译按钮被点击');
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      this.translateSelection(text, event);
      this.hideTranslationButton();
    });
    
    // 添加鼠标悬停效果
    this.translationButton.addEventListener('mouseenter', () => {
      this.translationButton.style.transform = 'scale(1.1)';
    });
    
    this.translationButton.addEventListener('mouseleave', () => {
      this.translationButton.style.transform = 'scale(1)';
    });
    
    document.body.appendChild(this.translationButton);
    
    // 确保按钮在最上层
    setTimeout(() => {
      if (this.translationButton) {
        document.body.appendChild(this.translationButton);
      }
    }, 0);
  }

  hideTranslationButton() {
    if (this.translationButton) {
      this.translationButton.remove();
      this.translationButton = null;
    }
  }

  async translateSelection(text, event) {
    if (this.isTranslating) return;
    
    this.isTranslating = true;
    this.showPopup(event);
    this.showProgress();
    
    try {
      // 获取上下文
      const context = this.getContext(text);
      
      // 获取当前页面URL用于缓存
      const pageUrl = window.location.href;
      
      // 发送到后台脚本进行翻译（包含页面URL用于缓存）
      const response = await chrome.runtime.sendMessage({
        type: 'TRANSLATE_TEXT',
        text: text,
        context: context,
        pageUrl: pageUrl
      });
      
      if (response.success) {
        this.showTranslationResult(text, response.translatedText);
        
        // 显示缓存提示
        if (response.fromCache) {
          this.showCacheIndicator('使用缓存翻译');
        }
      } else {
        this.showError(response.error);
      }
      
    } catch (error) {
      console.error('翻译失败:', error);
      let errorMessage = '翻译失败';
      
      if (error.message) {
        errorMessage += `: ${error.message}`;
      } else if (typeof error === 'string') {
        errorMessage += `: ${error}`;
      }
      
      // 检查是否是网络错误
      if (errorMessage.includes('Extension context invalidated')) {
        errorMessage = '插件已重新加载，请刷新页面后重试';
      } else if (errorMessage.includes('Could not establish connection')) {
        errorMessage = '无法连接到插件后台，请检查插件是否已启用';
      }
      
      this.showError(errorMessage);
    } finally {
      this.isTranslating = false;
    }
  }

  getContext(text) {
    // 获取周围文本作为上下文
    const selection = window.getSelection();
    if (selection.rangeCount === 0) return '';
    
    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer;
    const element = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;
    
    // 获取周围文本
    const fullText = element.textContent || '';
    const textIndex = fullText.indexOf(text);
    
    if (textIndex === -1) return '';
    
    const contextStart = Math.max(0, textIndex - 200);
    const contextEnd = Math.min(fullText.length, textIndex + text.length + 200);
    
    return fullText.substring(contextStart, contextEnd);
  }

  generateCacheKey(text, context) {
    return `${text.slice(0, 50)}_${context.slice(0, 100)}`.hashCode();
  }

  showPopup(event) {
    const x = Math.min(event.clientX, window.innerWidth - 420);
    const y = Math.min(event.clientY, window.innerHeight - 200);
    
    this.popup.style.left = x + 'px';
    this.popup.style.top = y + 'px';
    this.popup.style.display = 'block';
  }

  hidePopup() {
    this.popup.style.display = 'none';
    this.hideSelectionHighlight();
    
    // 重置UI状态
    this.popup.querySelector('.ai-translator-original').style.display = 'none';
    this.popup.querySelector('.ai-translator-translated').style.display = 'none';
    this.popup.querySelector('.ai-translator-progress').style.display = 'none';
    this.popup.querySelector('.ai-translator-error').style.display = 'none';
  }

  showProgress() {
    const progressEl = this.popup.querySelector('.ai-translator-progress');
    const progressFill = this.popup.querySelector('.ai-translator-progress-fill');
    const progressText = this.popup.querySelector('.ai-translator-progress-text');
    
    progressEl.style.display = 'flex';
    progressFill.style.width = '0%';
    progressText.textContent = '翻译中...';
    
    // 隐藏其他内容
    this.popup.querySelector('.ai-translator-original').style.display = 'none';
    this.popup.querySelector('.ai-translator-translated').style.display = 'none';
    this.popup.querySelector('.ai-translator-error').style.display = 'none';
  }

  updateProgress(progress, currentChunk, totalChunks) {
    const progressFill = this.popup.querySelector('.ai-translator-progress-fill');
    const progressText = this.popup.querySelector('.ai-translator-progress-text');
    
    progressFill.style.width = progress + '%';
    progressText.textContent = `翻译中... ${currentChunk}/${totalChunks}`;
  }

  showTranslationResult(originalText, translatedText) {
    const originalEl = this.popup.querySelector('.ai-translator-original');
    const translatedEl = this.popup.querySelector('.ai-translator-translated');
    const progressEl = this.popup.querySelector('.ai-translator-progress');
    
    originalEl.textContent = `原文: ${originalText}`;
    translatedEl.textContent = translatedText;
    
    originalEl.style.display = 'block';
    translatedEl.style.display = 'block';
    progressEl.style.display = 'none';
  }

  showError(error) {
    const errorEl = this.popup.querySelector('.ai-translator-error');
    const progressEl = this.popup.querySelector('.ai-translator-progress');
    
    errorEl.textContent = error;
    errorEl.style.display = 'block';
    progressEl.style.display = 'none';
  }

  showCacheIndicator(message) {
    // 创建缓存提示
    let cacheIndicator = document.querySelector('.ai-cache-indicator');
    
    if (!cacheIndicator) {
      cacheIndicator = document.createElement('div');
      cacheIndicator.className = 'ai-cache-indicator';
      cacheIndicator.style.cssText = `
        position: fixed !important;
        top: 20px !important;
        left: 20px !important;
        z-index: 2147483647 !important;
        background: linear-gradient(135deg, #28a745 0%, #20c997 100%) !important;
        color: white !important;
        padding: 8px 12px !important;
        border-radius: 6px !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        box-shadow: 0 2px 8px rgba(40, 167, 69, 0.3) !important;
        opacity: 0 !important;
        transform: translateY(-10px) !important;
        transition: all 0.3s ease !important;
        backdrop-filter: blur(10px) !important;
      `;
      document.body.appendChild(cacheIndicator);
    }
    
    cacheIndicator.textContent = message;
    cacheIndicator.style.opacity = '1';
    cacheIndicator.style.transform = 'translateY(0)';
    
    // 2秒后自动隐藏
    setTimeout(() => {
      if (cacheIndicator.parentNode) {
        cacheIndicator.style.opacity = '0';
        cacheIndicator.style.transform = 'translateY(-10px)';
        setTimeout(() => {
          if (cacheIndicator.parentNode) {
            cacheIndicator.remove();
          }
        }, 300);
      }
    }, 2000);
  }

  // 全文翻译相关方法
  toggleFullPageTranslation() {
    if (this.isFullPageTranslating) {
      this.restoreOriginalContent();
    } else {
      this.translateFullPage();
    }
  }

  async translateFullPage() {
    if (this.isFullPageTranslating) return;
    
    this.isFullPageTranslating = true;
    this.fullPageButton.classList.add('translating');
    this.fullPageButton.querySelector('.btn-text').textContent = '翻译中...';
    
    try {
      this.showFullPageStatus('正在分析网页内容...', 0);
      
      // 提取页面文本元素
      const textElements = this.extractTextElements();
      console.log(`找到 ${textElements.length} 个文本元素`);
      
      if (textElements.length === 0) {
        this.showFullPageStatus('未找到需要翻译的内容', 0, 'warning');
        return;
      }
      
      // 获取批量翻译数量配置
      const config = await chrome.runtime.sendMessage({ type: 'GET_CONFIG' });
      const batchSize = config.batchSize || 100; // 默认100个元素，扩大10倍
      
      console.log(`使用批量翻译数量: ${batchSize}`);
      let translatedCount = 0;
      
      for (let i = 0; i < textElements.length; i += batchSize) {
        const batch = textElements.slice(i, i + batchSize);
        const progress = Math.round((i / textElements.length) * 100);
        
        this.showFullPageStatus(`正在翻译 ${i + 1}-${Math.min(i + batchSize, textElements.length)}/${textElements.length}`, progress);
        
        // 翻译当前批次
        await this.translateBatch(batch);
        
        translatedCount += batch.length;
        
        // 给UI更新的时间
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      this.showFullPageStatus(`翻译完成！已翻译 ${translatedCount} 个元素`, 100, 'success');
      this.fullPageButton.querySelector('.btn-text').textContent = '恢复原文字';
      
      // 3秒后隐藏状态提示
      setTimeout(() => {
        this.hideFullPageStatus();
      }, 3000);
      
    } catch (error) {
      console.error('全文翻译失败:', error);
      this.showFullPageStatus('翻译失败，请重试', 0, 'error');
      this.fullPageButton.querySelector('.btn-text').textContent = '翻译网页';
      this.isFullPageTranslating = false;
      this.fullPageButton.classList.remove('translating');
    }
  }

  extractTextElements() {
    const textElements = [];
    const excludeSelectors = [
      'script', 'style', 'noscript', 'iframe', 'object', 'embed',
      '.ai-fullpage-translate-btn', '.ai-fullpage-status', '.ai-translator-popup',
      '[contenteditable="true"]', 'input', 'textarea', 'select',
      'code', 'pre', '.highlight', '.code-block'
    ];
    
    // 获取所有文本节点
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          // 排除空文本和纯空白
          if (!node.textContent || !node.textContent.trim()) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // 排除特定元素
          const parent = node.parentElement;
          if (!parent || parent.closest(excludeSelectors.join(', '))) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // 排除太短或太长的文本
          const text = node.textContent.trim();
          if (text.length < 3 || text.length > 1000) {
            return NodeFilter.FILTER_REJECT;
          }
          
          // 排除纯数字或特殊字符
          if (/^[\d\s\W]+$/.test(text)) {
            return NodeFilter.FILTER_REJECT;
          }
          
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    
    let textNode;
    while (textNode = walker.nextNode()) {
      const parent = textNode.parentElement;
      // 收集所有文本节点，而不是每个父元素只保留一个
      // 这样可以正确处理包含链接的段落
      textElements.push({
        element: parent,
        originalText: textNode.textContent.trim(),
        textNode: textNode
      });
    }
    
    return textElements;
  }

  async translateBatch(batch) {
    for (const item of batch) {
      try {
        // 检查缓存
        const cacheKey = item.originalText.hashCode();
        if (this.translationCache.has(cacheKey)) {
          this.replaceElementText(item, this.translationCache.get(cacheKey));
          continue;
        }
        
        // 发送到后台翻译
        const response = await chrome.runtime.sendMessage({
          type: 'TRANSLATE_TEXT',
          text: item.originalText,
          context: this.getPageContext()
        });
        
        if (response.success) {
          this.translationCache.set(cacheKey, response.translatedText);
          this.replaceElementText(item, response.translatedText);
        }
        
      } catch (error) {
        console.error('翻译元素失败:', error);
      }
    }
  }

  replaceElementText(item, translatedText) {
    // 保存原始内容
    if (!this.originalContent.has(item.element)) {
      this.originalContent.set(item.element, item.originalText);
    }
    
    // 替换文本内容
    item.textNode.textContent = translatedText;
    
    // 添加已翻译标记
    item.element.classList.add('ai-translated-element');
  }

  getPageContext() {
    // 获取页面标题和描述作为上下文
    const title = document.title || '';
    const description = document.querySelector('meta[name="description"]')?.content || '';
    const h1 = document.querySelector('h1')?.textContent || '';
    
    return `页面标题: ${title}\n页面描述: ${description}\n主标题: ${h1}`;
  }

  showFullPageStatus(message, progress = 0, type = 'info') {
    let status = document.querySelector('.ai-fullpage-status');
    
    if (!status) {
      status = document.createElement('div');
      status.className = 'ai-fullpage-status';
      status.innerHTML = `
        <div class="status-message"></div>
        <div class="status-progress">
          <div class="status-progress-bar" style="width: 0%"></div>
        </div>
      `;
      document.body.appendChild(status);
    }
    
    status.querySelector('.status-message').textContent = message;
    status.querySelector('.status-progress-bar').style.width = `${progress}%`;
    
    // 设置颜色主题
    if (type === 'error') {
      status.style.background = 'rgba(220, 53, 69, 0.9)';
    } else if (type === 'success') {
      status.style.background = 'rgba(40, 167, 69, 0.9)';
    } else if (type === 'warning') {
      status.style.background = 'rgba(255, 193, 7, 0.9)';
      status.style.color = '#333';
    } else {
      status.style.background = 'rgba(0, 0, 0, 0.8)';
      status.style.color = 'white';
    }
    
    status.classList.add('show');
  }

  hideFullPageStatus() {
    const status = document.querySelector('.ai-fullpage-status');
    if (status) {
      status.classList.remove('show');
    }
  }

  restoreOriginalContent() {
    if (!this.isFullPageTranslating) return;
    
    this.showFullPageStatus('正在恢复原文字...', 0);
    
    let restoredCount = 0;
    const totalCount = this.originalContent.size;
    
    for (const [element, originalText] of this.originalContent) {
      // 恢复原始文本
      const textNode = Array.from(element.childNodes).find(
        node => node.nodeType === Node.TEXT_NODE
      );
      
      if (textNode) {
        textNode.textContent = originalText;
      }
      
      // 移除翻译标记
      element.classList.remove('ai-translated-element');
      
      restoredCount++;
      const progress = Math.round((restoredCount / totalCount) * 100);
      this.showFullPageStatus(`正在恢复 ${restoredCount}/${totalCount}`, progress);
    }
    
    // 清空缓存
    this.originalContent.clear();
    this.isFullPageTranslating = false;
    
    this.fullPageButton.classList.remove('translating');
    this.fullPageButton.querySelector('.btn-text').textContent = '翻译网页';
    
    this.showFullPageStatus('已恢复原文字', 100, 'success');
    
    setTimeout(() => {
      this.hideFullPageStatus();
    }, 2000);
  }

  // 处理新添加的元素 - 优化动态内容翻译
  processNewElement(element) {
    // 检查是否已经翻译过
    if (element.classList && element.classList.contains('ai-translated-element')) {
      return;
    }
    
    // 排除不需要处理的元素
    const excludeSelectors = [
      'script', 'style', 'noscript', 'iframe', 'object', 'embed',
      '.ai-fullpage-translate-btn', '.ai-fullpage-status', '.ai-translator-popup'
    ];
    
    if (element.closest && element.closest(excludeSelectors.join(', '))) {
      return;
    }
    
    // 使用防抖处理，避免频繁翻译
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    
    this.debounceTimer = setTimeout(() => {
      this.translateNewElementContent(element);
    }, 1000); // 1秒防抖
  }

  translateNewElementContent(element) {
    if (!this.isFullPageTranslating) return;
    
    // 获取元素中的所有文本节点
    const walker = document.createTreeWalker(
      element,
      NodeFilter.SHOW_TEXT,
      null
    );
    
    let textNode;
    const textNodes = [];
    while (textNode = walker.nextNode()) {
      const text = textNode.textContent.trim();
      if (text.length >= 3 && text.length <= 1000 && !/^[\d\s\W]+$/.test(text)) {
        textNodes.push({
          textNode: textNode,
          originalText: text
        });
      }
    }
    
    // 批量翻译新文本
    if (textNodes.length > 0) {
      this.translateDynamicContent(textNodes);
    }
  }

  async translateDynamicContent(textNodes) {
    for (const item of textNodes) {
      try {
        const cacheKey = item.originalText.hashCode();
        
        // 检查缓存
        if (this.translationCache.has(cacheKey)) {
          item.textNode.textContent = this.translationCache.get(cacheKey);
          continue;
        }
        
        // 翻译新文本
        const response = await chrome.runtime.sendMessage({
          type: 'TRANSLATE_TEXT',
          text: item.originalText,
          context: this.getPageContext()
        });
        
        if (response.success) {
          this.translationCache.set(cacheKey, response.translatedText);
          item.textNode.textContent = response.translatedText;
          
          // 保存原始内容（如果还没有保存）
          const parent = item.textNode.parentElement;
          if (parent && !this.originalContent.has(parent)) {
            this.originalContent.set(parent, item.originalText);
          }
          
          // 添加翻译标记
          if (parent && !parent.classList.contains('ai-translated-element')) {
            parent.classList.add('ai-translated-element');
          }
        }
        
      } catch (error) {
        console.error('动态内容翻译失败:', error);
      }
    }
  }

  handleNewTextContent(text, node) {
    // 处理新添加的文本内容
    if (!this.isFullPageTranslating) return;
    
    const cacheKey = text.hashCode();
    if (this.translationCache.has(cacheKey)) {
      node.textContent = this.translationCache.get(cacheKey);
      return;
    }
    
    // 使用防抖避免频繁翻译
    if (this.textDebounceTimer) {
      clearTimeout(this.textDebounceTimer);
    }
    
    this.textDebounceTimer = setTimeout(() => {
      this.translateSingleTextNode(node, text);
    }, 500);
  }

  async translateSingleTextNode(node, originalText) {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'TRANSLATE_TEXT',
        text: originalText,
        context: this.getPageContext()
      });
      
      if (response.success) {
        const cacheKey = originalText.hashCode();
        this.translationCache.set(cacheKey, response.translatedText);
        node.textContent = response.translatedText;
        
        // 保存原始内容
        const parent = node.parentElement;
        if (parent && !this.originalContent.has(parent)) {
          this.originalContent.set(parent, originalText);
        }
        
        // 添加翻译标记
        if (parent && !parent.classList.contains('ai-translated-element')) {
          parent.classList.add('ai-translated-element');
        }
      }
    } catch (error) {
      console.error('单文本节点翻译失败:', error);
    }
  }

  // 自动翻译功能
  async checkAutoTranslation() {
    try {
      console.log('开始检查自动翻译功能');
      // 获取配置
      const config = await chrome.runtime.sendMessage({ type: 'GET_CONFIG' });
      console.log('获取到的配置:', config);
      
      if (!config.autoTranslate) {
        console.log('自动翻译未启用');
        return;
      }
      
      this.autoTranslateEnabled = true;
      console.log('自动翻译已启用，准备执行翻译检查');
      
      // 等待页面加载完成
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
          console.log('DOM加载完成，执行自动翻译');
          this.performAutoTranslation(config);
        });
      } else {
        // 如果页面已经加载，延迟执行以等待动态内容
        console.log(`页面已加载，延迟${config.translationDelay}秒后执行自动翻译`);
        setTimeout(() => {
          console.log('延迟时间到，执行自动翻译');
          this.performAutoTranslation(config);
        }, config.translationDelay * 1000);
      }
      
    } catch (error) {
      console.error('自动翻译检查失败:', error);
    }
  }

  async performAutoTranslation(config) {
    try {
      console.log('开始自动翻译检查');
      
      // 检查是否已经翻译过此页面（避免重复翻译）
      if (document.body.classList.contains('ai-auto-translated')) {
        console.log('页面已经自动翻译过，跳过');
        return;
      }
      
      // 检查是否是中文页面（不需要翻译）
      const pageLang = document.documentElement.lang || document.querySelector('html')?.getAttribute('lang') || '';
      if (pageLang.startsWith('zh') || pageLang.startsWith('cn')) {
        console.log('页面已经是中文，不需要翻译');
        return;
      }
      
      // 获取页面主要文本内容
      const pageText = this.extractMainPageText();
      
      if (!pageText || pageText.length < 50) { // 降低阈值到50字符
        console.log('页面文本太少，不进行自动翻译');
        return;
      }
      
      console.log(`提取到页面文本，长度: ${pageText.length}`);
      
      // 检测页面语言
      const detectionResult = await chrome.runtime.sendMessage({
        type: 'DETECT_LANGUAGE',
        text: pageText.substring(0, 1000) // 限制文本长度避免超时
      });
      
      if (!detectionResult || detectionResult.language === 'unknown') {
        console.log('无法检测页面语言');
        return;
      }
      
      this.pageLanguage = detectionResult.language;
      console.log(`检测到页面语言: ${this.pageLanguage}, 置信度: ${detectionResult.confidence}, 方法: ${detectionResult.method}`);
      
      // 检查是否应该自动翻译
      const checkResult = await chrome.runtime.sendMessage({
        type: 'CHECK_AUTO_TRANSLATE',
        detectedLanguage: this.pageLanguage
      });
      
      if (!checkResult.shouldTranslate) {
        console.log(`不自动翻译: ${checkResult.reason}`);
        return;
      }
      
      console.log('满足自动翻译条件，开始翻译');
      
      // 显示自动翻译状态
      this.showAutoTranslateStatus(`检测到${this.getLanguageName(this.pageLanguage)}网页，正在自动翻译...`);
      
      // 标记页面为已自动翻译
      document.body.classList.add('ai-auto-translated');
      
      // 延迟后开始翻译（给用户一点准备时间）
      setTimeout(() => {
        this.startAutoTranslation();
      }, 1500);
      
    } catch (error) {
      console.error('自动翻译执行失败:', error);
    }
  }

  extractMainPageText() {
    try {
      // 获取页面的主要文本内容
      const selectors = [
        'main', 'article', '.content', '.main', '#content', '#main',
        '.post', '.entry', '.article', '.text', '.body'
      ];
      
      let mainElement = null;
      
      // 尝试找到主要内容区域
      for (const selector of selectors) {
        mainElement = document.querySelector(selector);
        if (mainElement) break;
      }
      
      // 如果没找到特定区域，使用body
      if (!mainElement) {
        mainElement = document.body;
      }
      
      // 提取文本内容
      const textContent = mainElement.textContent || '';
      
      // 清理和过滤文本
      const cleanedText = textContent
        .replace(/\s+/g, ' ')
        .replace(/[^\w\s\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/g, ' ')
        .trim();
      
      return cleanedText;
      
    } catch (error) {
      console.error('提取页面文本失败:', error);
      return '';
    }
  }

  getLanguageName(languageCode) {
    const languageNames = {
      'en': '英文',
      'ja': '日文',
      'ko': '韩文',
      'fr': '法文',
      'de': '德文',
      'es': '西班牙文',
      'ru': '俄文',
      'ar': '阿拉伯文',
      'zh': '中文'
    };
    
    return languageNames[languageCode] || languageCode;
  }

  showAutoTranslateStatus(message) {
    // 创建或更新自动翻译状态提示
    let status = document.querySelector('.ai-auto-translate-status');
    
    if (!status) {
      status = document.createElement('div');
      status.className = 'ai-auto-translate-status';
      status.innerHTML = `
        <div class="status-message"></div>
        <div class="status-close">×</div>
      `;
      document.body.appendChild(status);
      
      // 添加关闭按钮事件
      status.querySelector('.status-close').addEventListener('click', () => {
        status.remove();
      });
    }
    
    status.querySelector('.status-message').textContent = message;
    status.classList.add('show');
    
    // 5秒后自动隐藏
    setTimeout(() => {
      if (status.parentNode) {
        status.remove();
      }
    }, 5000);
  }

  async startAutoTranslation() {
    try {
      // 直接调用现有的全文翻译功能
      await this.translateFullPage();
      
      // 更新按钮状态以反映自动翻译
      this.fullPageButton.querySelector('.btn-text').textContent = '自动翻译';
      this.showAutoTranslateStatus('自动翻译完成！');
      
    } catch (error) {
      console.error('自动翻译失败:', error);
      this.showAutoTranslateStatus('自动翻译失败，请手动翻译');
    }
  }
}

// 添加hashCode方法到String原型
String.prototype.hashCode = function() {
  let hash = 0;
  if (this.length === 0) return hash;
  for (let i = 0; i < this.length; i++) {
    const char = this.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash;
};

// 初始化页面翻译器
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new PageTranslator();
  });
} else {
  new PageTranslator();
}
