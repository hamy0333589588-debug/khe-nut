import './styles/main.css';
import { mountStage1Shell } from './ui/stage1-shell';

const appRoot = document.querySelector<HTMLElement>('#app');
if (!appRoot) {
  throw new Error('Không tìm thấy phần tử #app để khởi chạy Khe Nứt.');
}

mountStage1Shell(appRoot);
