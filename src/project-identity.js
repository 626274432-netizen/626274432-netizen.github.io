import './project-identity.css';

export const SITE_NAME = '牛牛电气工作站';
export const DEFAULT_PROJECT_NAME = '企业配电站智慧管理系统';
export const PROJECT_NAME_LIMIT = 80;

export function setProjectTitle(name) {
  document.title = name ? `${name} · ${SITE_NAME}` : `${SITE_NAME} · 模板与导入工作台`;
}

export function editProjectName(currentName, onSave) {
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = 'project-name-dialog';
  dialog.setAttribute('aria-labelledby', 'project-name-dialog-title');
  dialog.innerHTML = `<form novalidate>
    <div class="dialog-head"><h2 id="project-name-dialog-title">修改项目名称</h2><button type="button" class="project-dialog-close" aria-label="关闭项目名称编辑">×</button></div>
    <p class="project-name-help">用于配电站页面的主标题，保存后立即更新。</p>
    <label for="project-name-edit">项目名称</label>
    <input id="project-name-edit" name="projectName" type="text" maxlength="${PROJECT_NAME_LIMIT}" required autocomplete="off" aria-describedby="project-name-example project-name-error">
    <p id="project-name-example" class="project-name-help">例如：某某某企业配电站智慧管理系统 · 最多 ${PROJECT_NAME_LIMIT} 字</p>
    <p id="project-name-error" class="project-name-error" role="alert"></p>
    <div class="dialog-actions"><button type="button" class="button quiet project-name-cancel">取消</button><button type="submit" class="button primary">保存名称</button></div>
  </form>`;
  const input = dialog.querySelector('input');
  const error = dialog.querySelector('#project-name-error');
  input.value = currentName;
  input.placeholder = '例如：某某某企业配电站智慧管理系统';
  dialog.querySelector('.project-dialog-close').onclick = () => dialog.close();
  dialog.querySelector('.project-name-cancel').onclick = () => dialog.close();
  input.oninput = () => { error.textContent = ''; input.removeAttribute('aria-invalid'); };
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name || name.length > PROJECT_NAME_LIMIT) {
      error.textContent = `请填写 1–${PROJECT_NAME_LIMIT} 字的项目名称。`;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    try {
      onSave(name);
      dialog.close();
    } catch {
      error.textContent = '名称未保存，浏览器存储暂不可用，请重试。';
    }
  };
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
  input.focus();
  input.select();
}
