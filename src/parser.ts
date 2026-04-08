import { XMLParser } from 'fast-xml-parser';
import * as fs from 'fs';
import * as path from 'path';
import {
  Patent,
  BibliographicData,
  Claim,
  Description,
  Drawing,
  Entity,
  PriorityData,
  PatentMeta,
  ParserOptions,
  BatchParseResult,
} from './types';

const DEFAULT_OPTIONS: Required<ParserOptions> = {
  parseDescription: true,
  parseClaims: true,
  parseDrawings: true,
  trimText: true,
};

/**
 * CNIPA/WIPO 公开专利 XML 解析器
 *
 * 支持解析以下格式：
 * - CNIPA 公开专利 XML（cn-patent-document）
 * - CNIPA 申请文件 XML（cn-application-body）
 * - WIPO ST.36 格式
 */
export class PatentDataParser {
  private xmlParser: XMLParser;
  private options: Required<ParserOptions>;

  constructor(options?: ParserOptions) {
    this.options = { ...DEFAULT_OPTIONS, ...options };

    this.xmlParser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      trimValues: this.options.trimText,
      isArray: (name) => {
        // 这些元素可能出现多次，强制解析为数组
        const arrayTags = [
          'claim', 'claim-text', 'p', 'heading',
          'inventor', 'applicant', 'agent',
          'classification-ipcr', 'classification-cpc',
          'priority-claim', 'figure', 'img',
          'patent-document', 'cn-patent-document',
        ];
        return arrayTags.includes(name);
      },
    });
  }

  /**
   * 解析 XML 字符串
   */
  parse(xmlContent: string): Patent {
    const parsed = this.xmlParser.parse(xmlContent);

    // 检测文档类型
    const doc = this.findRootDocument(parsed);
    if (!doc) {
      throw new Error('无法识别的专利XML格式：未找到根文档元素');
    }

    const meta = this.extractMeta(doc);
    const bibliographic = this.extractBibliographic(doc);
    const abstract = this.extractAbstract(doc);
    const claims = this.options.parseClaims ? this.extractClaims(doc) : [];
    const description = this.options.parseDescription ? this.extractDescription(doc) : undefined;
    const drawings = this.options.parseDrawings ? this.extractDrawings(doc) : [];

    return { bibliographic, abstract, claims, description, drawings, meta };
  }

  /**
   * 解析 XML 文件
   */
  parseFile(filePath: string): Patent {
    const content = fs.readFileSync(filePath, 'utf-8');
    const patent = this.parse(content);
    patent.meta.fileName = path.basename(filePath);
    return patent;
  }

  /**
   * 批量解析目录下的 XML 文件
   */
  parseDirectory(dirPath: string, pattern: string = '*.xml'): BatchParseResult {
    const startTime = Date.now();
    const patents: Patent[] = [];
    const errors: { file: string; error: string }[] = [];

    const files = fs.readdirSync(dirPath).filter((f) => {
      if (pattern === '*.xml') return f.endsWith('.xml');
      return f.match(new RegExp(pattern.replace('*', '.*')));
    });

    for (const file of files) {
      try {
        const patent = this.parseFile(path.join(dirPath, file));
        patents.push(patent);
      } catch (e) {
        errors.push({
          file,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return {
      patents,
      errors,
      stats: {
        total: files.length,
        success: patents.length,
        failed: errors.length,
        elapsed: Date.now() - startTime,
      },
    };
  }

  /**
   * 将解析结果转为扁平化 JSON（适合数据库导入）
   */
  toFlatJSON(patent: Patent): Record<string, any> {
    return {
      title: patent.bibliographic.title,
      title_en: patent.bibliographic.titleEn || '',
      application_number: patent.bibliographic.applicationNumber,
      application_date: patent.bibliographic.applicationDate,
      publication_number: patent.bibliographic.publicationNumber,
      publication_date: patent.bibliographic.publicationDate,
      kind: patent.bibliographic.kind,
      ipc: patent.bibliographic.ipcClassifications.join('; '),
      cpc: patent.bibliographic.cpcClassifications.join('; '),
      applicants: patent.bibliographic.applicants.map((a) => a.name).join('; '),
      inventors: patent.bibliographic.inventors.join('; '),
      agency: patent.bibliographic.agency || '',
      agents: patent.bibliographic.agents.join('; '),
      abstract: patent.abstract || '',
      claims_count: patent.claims.length,
      independent_claims_count: patent.claims.filter((c) => c.type === 'independent').length,
      claims_text: patent.claims.map((c) => `${c.num}. ${c.text}`).join('\n'),
      source: patent.meta.source,
      lang: patent.meta.lang,
      country: patent.meta.country,
    };
  }

  // ===== 私有方法 =====

  private findRootDocument(parsed: any): any {
    // CNIPA 公开专利
    if (parsed['cn-patent-document']) {
      const docs = parsed['cn-patent-document'];
      return Array.isArray(docs) ? docs[0] : docs;
    }
    // 带命名空间的格式
    const nsKey = Object.keys(parsed).find(
      (k) => k.includes('PatentDocumentAndRelated') || k.includes('patent-document')
    );
    if (nsKey) return parsed[nsKey];
    // 申请文件格式
    if (parsed['cn-application-body']) return parsed['cn-application-body'];
    // WIPO 格式
    if (parsed['patent-document']) {
      const docs = parsed['patent-document'];
      return Array.isArray(docs) ? docs[0] : docs;
    }
    return null;
  }

  private extractMeta(doc: any): PatentMeta {
    const lang = doc['@_lang'] || 'zh';
    const country = doc['@_country'] || 'CN';

    let source: PatentMeta['source'] = 'unknown';
    if (country === 'CN') source = 'cnipa';
    else if (doc['@_file']?.includes('WO')) source = 'wipo';
    else if (doc['@_file']?.includes('EP')) source = 'epo';

    return {
      source,
      lang,
      country,
      dtdVersion: doc['@_dtd-version'] || doc['@_xsdVersion'] || undefined,
      fileName: doc['@_file'] || undefined,
      dateProduced: doc['@_dateProduced'] || doc['@_date-produced'] || undefined,
    };
  }

  private extractBibliographic(doc: any): BibliographicData {
    const biblio = doc['bibliographic-data'] || doc['cn-bibliographic-data'] || {};
    const pubRef = biblio['publication-reference']?.['document-id'] || {};
    const appRef = biblio['application-reference']?.['document-id'] || {};

    return {
      title: this.extractText(
        biblio['invention-title'] || doc['description']?.['invention-title']
      ),
      titleEn: this.extractTextByLang(biblio['invention-title'], 'en'),
      applicationNumber: this.extractText(appRef['doc-number']),
      applicationDate: this.extractText(appRef['date']),
      publicationNumber: this.extractText(pubRef['doc-number']) || doc['@_docNumber'] || '',
      publicationDate: this.extractText(pubRef['date']) || doc['@_datePublication'] || '',
      kind: this.extractText(pubRef['kind']) || doc['@_kind'] || '',
      ipcClassifications: this.extractClassifications(biblio, 'ipc'),
      cpcClassifications: this.extractClassifications(biblio, 'cpc'),
      applicants: this.extractEntities(biblio, 'applicant'),
      inventors: this.extractInventors(biblio),
      agency: this.extractText(biblio['cn-agents']?.['cn-agent']?.['addressbook']?.['orgname']),
      agents: this.extractAgents(biblio),
      priorities: this.extractPriorities(biblio),
    };
  }

  private extractAbstract(doc: any): string | undefined {
    const abs = doc['cn-abstract'] || doc['abstract'];
    if (!abs) return undefined;

    const paragraphs = this.ensureArray(abs['p']);
    return paragraphs.map((p: any) => this.extractText(p)).filter(Boolean).join('\n');
  }

  private extractClaims(doc: any): Claim[] {
    const claimsSection = doc['cn-claims'] || doc['claims'];
    if (!claimsSection) return [];

    const claimElements = this.ensureArray(claimsSection['claim']);
    return claimElements.map((c: any, index: number) => {
      const num = parseInt(c['@_num'] || String(index + 1));
      const text = this.extractClaimText(c);
      const type = this.detectClaimType(text);
      const dependsOn = type === 'dependent' ? this.extractDependency(text) : undefined;

      return { num, type, text, dependsOn };
    });
  }

  private extractDescription(doc: any): Description | undefined {
    const desc = doc['description'];
    if (!desc) return undefined;

    return {
      technicalField: this.extractSectionParagraphs(desc['technical-field']),
      backgroundArt: this.extractSectionParagraphs(desc['background-art']),
      disclosure: this.extractSectionParagraphs(desc['disclosure']),
      drawingsDescription: this.extractSectionParagraphs(desc['description-of-drawings']),
      embodiments: this.extractSectionParagraphs(
        desc['mode-for-invention'] || desc['best-mode']
      ),
    };
  }

  private extractDrawings(doc: any): Drawing[] {
    const drawingsSection = doc['cn-drawings'] || doc['drawings'];
    if (!drawingsSection) return [];

    const figures = this.ensureArray(drawingsSection['figure']);
    return figures.map((fig: any) => ({
      figureNumber: fig['@_num'] || fig['@_id'] || '',
      file: fig['img']?.[0]?.['@_file'] || fig['img']?.['@_file'] || undefined,
      format: fig['img']?.[0]?.['@_img-format'] || fig['img']?.['@_img-format'] || undefined,
    }));
  }

  // ===== 辅助方法 =====

  private extractText(node: any): string {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (typeof node === 'number') return String(node);
    if (Array.isArray(node)) {
      // 多语言标题取中文
      const zh = node.find((n: any) => n['@_lang'] === 'zh');
      if (zh) return this.extractText(zh);
      return this.extractText(node[0]);
    }
    if (node['#text'] !== undefined) return String(node['#text']);

    // 递归拼接子文本
    const parts: string[] = [];
    for (const key of Object.keys(node)) {
      if (key.startsWith('@_')) continue;
      parts.push(this.extractText(node[key]));
    }
    return parts.join('');
  }

  private extractTextByLang(node: any, lang: string): string | undefined {
    if (!node || !Array.isArray(node)) return undefined;
    const match = node.find((n: any) => n['@_lang'] === lang);
    return match ? this.extractText(match) : undefined;
  }

  private extractClaimText(claim: any): string {
    const texts = this.ensureArray(claim['claim-text']);
    return texts
      .map((ct: any) => this.extractText(ct))
      .filter(Boolean)
      .join('');
  }

  private detectClaimType(text: string): 'independent' | 'dependent' {
    return /根据权利要求\d+|如权利要求\d+|according to claim/i.test(text)
      ? 'dependent'
      : 'independent';
  }

  private extractDependency(text: string): number | undefined {
    const match = text.match(/根据权利要求(\d+)|如权利要求(\d+)|claim\s+(\d+)/i);
    if (match) {
      return parseInt(match[1] || match[2] || match[3]);
    }
    return undefined;
  }

  private extractSectionParagraphs(section: any): string[] {
    if (!section) return [];
    const paragraphs = this.ensureArray(section['p'] || section);
    return paragraphs
      .map((p: any) => this.extractText(p))
      .filter((t: string) => t.length > 0);
  }

  private extractClassifications(biblio: any, type: 'ipc' | 'cpc'): string[] {
    const key = type === 'ipc' ? 'classification-ipcr' : 'classification-cpc';
    const classifications = biblio['classifications-ipcr']?.[key]
      || biblio['patent-classifications']?.[key]
      || [];
    return this.ensureArray(classifications)
      .map((c: any) => this.extractText(c['text'] || c['classification-symbol'] || c))
      .filter(Boolean);
  }

  private extractEntities(biblio: any, role: string): Entity[] {
    const section = biblio['cn-parties']?.[`cn-${role}s`]?.[`cn-${role}`]
      || biblio['parties']?.[`${role}s`]?.[role]
      || [];
    return this.ensureArray(section).map((e: any) => {
      const book = e['addressbook'] || e;
      return {
        name: this.extractText(book['orgname'] || book['last-name'] || book['name']),
        address: this.extractText(book['address']?.['address-1']),
        country: this.extractText(book['address']?.['country']),
      };
    }).filter((e) => e.name);
  }

  private extractInventors(biblio: any): string[] {
    const section = biblio['cn-parties']?.['cn-inventors']?.['cn-inventor']
      || biblio['parties']?.['inventors']?.['inventor']
      || [];
    return this.ensureArray(section)
      .map((inv: any) => {
        const book = inv['addressbook'] || inv;
        return this.extractText(book['last-name'] || book['name'] || book);
      })
      .filter(Boolean);
  }

  private extractAgents(biblio: any): string[] {
    const section = biblio['cn-agents']?.['cn-agent']
      || biblio['agents']?.['agent']
      || [];
    return this.ensureArray(section)
      .map((a: any) => {
        const book = a['addressbook'] || a;
        return this.extractText(book['last-name'] || book['name'] || book);
      })
      .filter(Boolean);
  }

  private extractPriorities(biblio: any): PriorityData[] {
    const claims = biblio['priority-claims']?.['priority-claim'] || [];
    return this.ensureArray(claims).map((pc: any) => ({
      country: this.extractText(pc['country']),
      docNumber: this.extractText(pc['doc-number']),
      date: this.extractText(pc['date']),
    }));
  }

  private ensureArray(val: any): any[] {
    if (!val) return [];
    return Array.isArray(val) ? val : [val];
  }
}
