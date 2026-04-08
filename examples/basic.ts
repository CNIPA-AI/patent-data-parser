/**
 * 基础示例：解析一份CNIPA公开专利XML
 */
import { PatentDataParser } from '../src';

const parser = new PatentDataParser();

// 示例：解析 XML 字符串
const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<cn-patent-document lang="zh" country="CN" doc-number="119000001" kind="A" date-published="20240901">
  <cn-bibliographic-data>
    <invention-title lang="zh">一种基于深度学习的图像识别方法</invention-title>
    <publication-reference>
      <document-id>
        <country>CN</country>
        <doc-number>119000001</doc-number>
        <kind>A</kind>
        <date>20240901</date>
      </document-id>
    </publication-reference>
    <application-reference>
      <document-id>
        <country>CN</country>
        <doc-number>202410001234</doc-number>
        <date>20240315</date>
      </document-id>
    </application-reference>
    <classifications-ipcr>
      <classification-ipcr>
        <text>G06V 10/82</text>
      </classification-ipcr>
      <classification-ipcr>
        <text>G06N 3/08</text>
      </classification-ipcr>
    </classifications-ipcr>
    <cn-parties>
      <cn-applicants>
        <cn-applicant>
          <addressbook>
            <orgname>某某科技有限公司</orgname>
            <address><country>CN</country><address-1>北京市海淀区中关村大街1号</address-1></address>
          </addressbook>
        </cn-applicant>
      </cn-applicants>
      <cn-inventors>
        <cn-inventor>
          <addressbook><last-name>张三</last-name></addressbook>
        </cn-inventor>
        <cn-inventor>
          <addressbook><last-name>李四</last-name></addressbook>
        </cn-inventor>
      </cn-inventors>
    </cn-parties>
  </cn-bibliographic-data>
  <cn-claims>
    <claim num="1">
      <claim-text>一种基于深度学习的图像识别方法，其特征在于，包括以下步骤：获取待识别图像；对待识别图像进行预处理；将预处理后的图像输入预训练的深度神经网络模型；输出识别结果。</claim-text>
    </claim>
    <claim num="2">
      <claim-text>根据权利要求1所述的方法，其特征在于，所述预处理包括图像归一化、数据增强和尺寸调整。</claim-text>
    </claim>
    <claim num="3">
      <claim-text>根据权利要求1所述的方法，其特征在于，所述深度神经网络模型采用ResNet-50架构。</claim-text>
    </claim>
  </cn-claims>
  <description>
    <invention-title lang="zh">一种基于深度学习的图像识别方法</invention-title>
    <technical-field>
      <p num="0001">本发明涉及计算机视觉技术领域，具体涉及一种基于深度学习的图像识别方法。</p>
    </technical-field>
    <background-art>
      <p num="0002">随着人工智能技术的快速发展，图像识别技术在安防监控、自动驾驶等领域得到广泛应用。</p>
      <p num="0003">现有的图像识别方法存在精度不足、计算开销大等问题。</p>
    </background-art>
    <disclosure>
      <p num="0004">为解决上述技术问题，本发明提供一种基于深度学习的图像识别方法。</p>
    </disclosure>
    <mode-for-invention>
      <p num="0005">下面结合实施例对本发明进行详细描述。</p>
    </mode-for-invention>
  </description>
  <cn-abstract>
    <p>本发明公开了一种基于深度学习的图像识别方法，通过预训练的深度神经网络实现高精度图像识别，适用于安防监控、自动驾驶等场景。</p>
  </cn-abstract>
</cn-patent-document>`;

const patent = parser.parse(sampleXml);

console.log('=== 解析结果 ===\n');
console.log('发明名称:', patent.bibliographic.title);
console.log('申请号:', patent.bibliographic.applicationNumber);
console.log('公开号:', patent.bibliographic.publicationNumber);
console.log('公开日:', patent.bibliographic.publicationDate);
console.log('IPC分类:', patent.bibliographic.ipcClassifications.join(', '));
console.log('申请人:', patent.bibliographic.applicants.map(a => a.name).join(', '));
console.log('发明人:', patent.bibliographic.inventors.join(', '));
console.log('摘要:', patent.abstract);
console.log('\n权利要求数:', patent.claims.length);
patent.claims.forEach(c => {
  console.log(`  权利要求${c.num} [${c.type}]: ${c.text.slice(0, 60)}...`);
});

console.log('\n说明书各部分段落数:');
if (patent.description) {
  console.log('  技术领域:', patent.description.technicalField.length, '段');
  console.log('  背景技术:', patent.description.backgroundArt.length, '段');
  console.log('  发明内容:', patent.description.disclosure.length, '段');
  console.log('  具体实施方式:', patent.description.embodiments.length, '段');
}

console.log('\n=== 扁平化 JSON ===\n');
const flat = parser.toFlatJSON(patent);
console.log(JSON.stringify(flat, null, 2));
