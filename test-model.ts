import { aiServerService } from './src/services/ai.service.server';
// @ts-expect-error - dotenv may not have type declarations installed
import * as dotenv from 'dotenv';

// Load env
dotenv.config();

async function testModel() {
  console.log('--- ĐANG KIỂM TRA MODEL MỚI ---');
  console.log('Model:', process.env.AI_MODEL);
  console.log('Provider:', process.env.AI_PROVIDER);
  console.log('-------------------------------');

  const testMessages = [
    { id: 1, role: 'user', content: 'vẽ đồ thị dao động điều hoà' }
  ];

  try {
    console.log('Đang gửi yêu cầu tới AI...');
    const startTime = Date.now();
    const response = await aiServerService.chatWithTutor(testMessages, 'animator', 'tutor_deep_think', false);
    const duration = (Date.now() - startTime) / 1000;

    console.log(`\nKết quả sau ${duration} giây:`);
    console.log('==============================');
    console.log(response.content);
    console.log('==============================');

    if (response.content.includes('~~~animator') && response.content.includes('{')) {
      console.log('\n✅ THÀNH CÔNG: Model trả về đúng định dạng JSON cho Animator.');
    } else {
      console.log('\n⚠️ CẢNH BÁO: Model không trả về đúng định dạng JSON yêu cầu.');
    }
  } catch (error) {
    console.error('\n❌ LỖI KẾT NỐI:', error);
  }
}

testModel();
