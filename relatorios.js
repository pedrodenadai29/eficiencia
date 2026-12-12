"use strict";

/**
 * FACCHINI - relatórios locais sem dependências ou transmissão de dados.
 * Gera arquivos OOXML (.xlsx) e PDF 1.4 diretamente no navegador.
 * Dados e critérios chegam de script.js via objeto explícito de relatório.
 */
(function (root) {
  const utf8 = new TextEncoder();
  const textBytes = (value) => utf8.encode(String(value));
  const concatBytes = (arrays) => {
    const size = arrays.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(size);
    let cursor = 0;
    arrays.forEach((part) => { out.set(part, cursor); cursor += part.length; });
    return out;
  };
  const word16 = (n) => [n & 255, (n >>> 8) & 255];
  const word32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  const xmlEscape = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const excelCol = (n) => {
    let result = "";
    for (let value = n; value > 0; value = Math.floor((value - 1) / 26)) {
      result = String.fromCharCode(65 + (value - 1) % 26) + result;
    }
    return result;
  };

  const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let crc = n;
    for (let j = 0; j < 8; j += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    return crc >>> 0;
  });
  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const item of bytes) crc = CRC_TABLE[(crc ^ item) & 255] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }
  function zipStore(entries) {
    const local = [], central = [];
    let offset = 0;
    const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (11 << 5) | 5;
    for (const [name, raw] of entries) {
      const nameBytes = textBytes(name);
      const data = typeof raw === "string" ? textBytes(raw) : raw;
      const crc = crc32(data);
      const localHeader = Uint8Array.from([
        ...word32(0x04034b50), ...word16(20), ...word16(0x0800), ...word16(0),
        ...word16(dosTime), ...word16(dosDate), ...word32(crc), ...word32(data.length),
        ...word32(data.length), ...word16(nameBytes.length), ...word16(0)
      ]);
      local.push(localHeader, nameBytes, data);
      const centralHeader = Uint8Array.from([
        ...word32(0x02014b50), ...word16(20), ...word16(20), ...word16(0x0800),
        ...word16(0), ...word16(dosTime), ...word16(dosDate), ...word32(crc),
        ...word32(data.length), ...word32(data.length), ...word16(nameBytes.length),
        ...word16(0), ...word16(0), ...word16(0), ...word16(0), ...word32(0),
        ...word32(offset)
      ]);
      central.push(centralHeader, nameBytes);
      offset += localHeader.length + nameBytes.length + data.length;
    }
    const dir = concatBytes(central);
    const end = Uint8Array.from([
      ...word32(0x06054b50), ...word16(0), ...word16(0),
      ...word16(entries.length), ...word16(entries.length), ...word32(dir.length),
      ...word32(offset), ...word16(0)
    ]);
    return concatBytes([...local, dir, end]);
  }

  /* E006 - estrutura de planilha corporativa, com estilos autocontidos e sem bibliotecas remotas. */
  const workbookStyles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
 <numFmts count="1"><numFmt numFmtId="164" formatCode="0.0&quot;%&quot;"/></numFmts>
 <fonts count="14">
  <font><sz val="10"/><name val="Aptos"/><color rgb="FF253247"/></font>
  <font><sz val="19"/><name val="Aptos Display"/><b/><color rgb="FFFFFFFF"/></font>
  <font><sz val="10"/><name val="Aptos"/><color rgb="FF4C5F77"/></font>
  <font><sz val="11"/><name val="Aptos"/><b/><color rgb="FFFFFFFF"/></font>
  <font><sz val="10"/><name val="Aptos"/><b/><color rgb="FF526681"/></font>
  <font><sz val="22"/><name val="Aptos Display"/><b/><color rgb="FF1C2B43"/></font>
  <font><sz val="10"/><name val="Aptos"/><b/><color rgb="FFFFFFFF"/></font>
  <font><sz val="10"/><name val="Aptos"/><color rgb="FF253247"/></font>
  <font><sz val="10"/><name val="Aptos"/><b/><color rgb="FF253247"/></font>
  <font><sz val="10"/><name val="Aptos"/><b/><color rgb="FFB42332"/></font>
  <font><sz val="10"/><name val="Aptos"/><b/><color rgb="FF08785B"/></font>
  <font><sz val="9"/><name val="Aptos"/><color rgb="FF607087"/></font>
  <font><sz val="22"/><name val="Aptos Display"/><b/><color rgb="FFB42332"/></font>
  <font><sz val="22"/><name val="Aptos Display"/><b/><color rgb="FF08785B"/></font>
 </fonts>
 <fills count="12"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF17263E"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFE3000F"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFE9F1FA"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFF4F7FB"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2DF"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFE8F6F0"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFECEE"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFE7ECF4"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF243651"/></patternFill></fill>
 </fills>
 <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
  <border><left/><right/><top/><bottom style="thin"><color rgb="FFDDE5EF"/></bottom><diagonal/></border></borders>
 <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
 <cellXfs count="24">
  <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="3" fillId="11" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="5" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="6" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="8" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" horizontal="center"/></xf>
  <xf numFmtId="0" fontId="7" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="8" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" horizontal="center"/></xf>
  <xf numFmtId="0" fontId="8" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="7" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="9" fillId="9" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="10" fillId="8" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="164" fontId="8" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"><alignment vertical="center" horizontal="center"/></xf>
  <xf numFmtId="164" fontId="8" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"><alignment vertical="center" horizontal="center"/></xf>
  <xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="12" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="13" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
  <xf numFmtId="0" fontId="11" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1" indent="1"/></xf>
  <xf numFmtId="0" fontId="7" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="7" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" indent="1"/></xf>
 </cellXfs>
 <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
 <dxfs count="2"><dxf><font><color rgb="FFB42332"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFFECEE"/></patternFill></fill></dxf>
 <dxf><font><color rgb="FF08785B"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFE8F6F0"/></patternFill></fill></dxf></dxfs>
</styleSheet>`;
  const styled=(v,s=7)=>({v,s});
  const calcCell=(f,cached,s=8)=>({v:cached,f,s});
  function makeStyledSheet(config) {
    const { rows, widths, merges=[], heights={}, filterRow=null, frozenRows=0, efficiencyColumn=null }=config;
    const maxCol=widths.length, lastRow=rows.length, endColumn=excelCol(maxCol);
    const rowXML=rows.map((row,r)=>{
      const cells=(row||[]).map((cell,c)=>{
        if (cell===null || cell===undefined) return '';
        const spec=(cell && typeof cell==='object' && 's' in cell) ? cell : styled(cell,0);
        const ref=`${excelCol(c+1)}${r+1}`;
        const {v,s}=spec;
        if(spec.f){
          if(!Number.isFinite(Number(v)))throw Error('Cache numerico invalido para formula: '+ref);
          return `<c r="${ref}" s="${s}"><f>${xmlEscape(spec.f)}</f><v>${Number(v)}</v></c>`;
        }
        if(v===null || v===undefined) return `<c r="${ref}" s="${s}"/>`;
        if(typeof v==='number' && Number.isFinite(v)) return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
        return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`;
      }).join('');
      const height=heights[r+1];
      return `<row r="${r+1}"${height?` ht="${height}" customHeight="1"`:''}>${cells}</row>`;
    }).join('');
    const mergeXML=merges.length?`<mergeCells count="${merges.length}">${merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:'';
    const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
    const filters=filterRow&&lastRow>filterRow ? `<autoFilter ref="A${filterRow}:${endColumn}${lastRow}"/>` : '';
    const conditional=efficiencyColumn&&lastRow>filterRow ? `<conditionalFormatting sqref="${efficiencyColumn}${filterRow+1}:${efficiencyColumn}${lastRow}"><cfRule type="cellIs" dxfId="0" priority="1" operator="lessThan"><formula>85</formula></cfRule><cfRule type="cellIs" dxfId="1" priority="2" operator="greaterThanOrEqual"><formula>85</formula></cfRule></conditionalFormatting>`:'';
    const frozen=frozenRows?`<pane ySplit="${frozenRows}" topLeftCell="A${frozenRows+1}" activePane="bottomLeft" state="frozen"/>`:'';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${endColumn}${Math.max(1,lastRow)}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0">${frozen}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="23"/><cols>${cols}</cols><sheetData>${rowXML}</sheetData>${mergeXML}${filters}${conditional}<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.18" footer="0.18"/><pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }
  function makeXlsx(payload) {
    const source=String(payload.dataOrigin||'Origem não informada');
    const blank=(n)=>Array(n).fill(null);
    const set=(grid,r,c,value,style)=>{while(grid.length<r)grid.push([]);grid[r-1][c-1]=value&&typeof value==='object'&&'f' in value?value:styled(value,style);};
    const merge=(grid,merges,ref,r1,c1,r2,c2,value,style)=>{
      for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)set(grid,r,c,null,style);
      set(grid,r1,c1,value,style); merges.push(ref);
    };
    const totals=payload.summary, pct=(n)=>Number(n||0);
    const localizedPct=(n)=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}).format(Number(n||0))+'%';
    const summary=[];const sm=[];const sh={1:42,2:29,4:27,5:23,6:38,7:25,9:28,11:27,15:28,22:27};
    merge(summary,sm,'A1:H1',1,1,1,8,'FACCHINI   |   GESTÃO DE EFICIÊNCIA',17);
    merge(summary,sm,'A2:H2',2,1,2,8,`RELATÓRIO EXECUTIVO  •  ${payload.factory}  •  ${payload.period}`,2);
    merge(summary,sm,'A4:H4',4,1,4,8,'DESEMPENHO INDUSTRIAL — VISÃO CONSOLIDADA',3);
    const kpis=[
      {first:1,last:2,label:totals.measuredCount?'EFICIÊNCIA MÉDIA MEDIDA':'ÍNDICE DE CAPACIDADE',value:totals.hasRecords?localizedPct(totals.averageEfficiency):'Sem dados',style:pct(totals.averageEfficiency)<85?18:19},
      {first:3,last:4,label:'PRODUÇÃO DIÁRIA',value:`${totals.dailyProduced===null?'—':totals.dailyProduced} / ${totals.hasRecords?totals.dailyPlanned:'—'} unidades`,style:5},
      {first:5,last:6,label:'ABSENTEÍSMO',value:localizedPct(totals.absenteeism),style:pct(totals.absenteeism)>5?18:5},
      {first:7,last:8,label:'SETORES EM ATENÇÃO',value:String(totals.attentionLines),style:pct(totals.attentionLines)>0?18:19}
    ];
    kpis.forEach(k=>{
      merge(summary,sm,`${excelCol(k.first)}5:${excelCol(k.last)}5`,5,k.first,5,k.last,k.label,4);
      merge(summary,sm,`${excelCol(k.first)}6:${excelCol(k.last)}7`,6,k.first,7,k.last,k.value,k.style);
    });
    merge(summary,sm,'A9:H9',9,1,9,8,'CAPACIDADE E EFETIVO — LEITURA GERENCIAL',3);
    const metrics=[
      ['Colaboradores presentes',totals.presentEmployees,'Colaboradores cadastrados',totals.registeredEmployees],
      ['Pessoas a solicitar',totals.employeesToRequest,'Possíveis cedentes',totals.employeesToLend],
      ['Eficiência teórica', '85%','Turno líquido de cálculo','468 minutos']
    ];
    metrics.forEach((line,i)=>{
      const r=10+i;
      merge(summary,sm,`A${r}:B${r}`,r,1,r,2,line[0],11);merge(summary,sm,`C${r}:D${r}`,r,3,r,4,line[1],12);
      merge(summary,sm,`E${r}:F${r}`,r,5,r,6,line[2],11);merge(summary,sm,`G${r}:H${r}`,r,7,r,8,line[3],12);
    });
    merge(summary,sm,'A15:H15',15,1,15,8,'TRÊS LINHAS COM MAIOR PRIORIDADE DE ACOMPANHAMENTO',3);
    [['PRODUTO','SETOR','EFICIÊNCIA (%)','PRESENTES','NECESSÁRIOS','EMPRÉSTIMOS','HORA EXTRA','RECOMENDAÇÃO']].forEach(row=>row.forEach((val,i)=>set(summary,16,i+1,val,6)));
    payload.rows.slice().sort((a,b)=>(a.measuredEfficiency??a.efficiency)-(b.measuredEfficiency??b.efficiency)).slice(0,3).forEach((row,i)=>{
      const r=17+i,style=i%2?9:7,ns=i%2?10:8;
      [row.product,row.sector,row.measuredEfficiency??row.efficiency,row.present,row.required,row.borrowPossible,row.overtimeMinutes,row.recommendation].forEach((value,j)=>set(summary,r,j+1,value,j===2?(i%2?16:15):typeof value==='number'?ns:style));
      sh[r]=48;
    });
    merge(summary,sm,'A22:H22',22,1,22,8,'ORIGEM, INTERPRETAÇÃO E CONDIÇÕES DE USO',3);
    const foot=[
      'Linhas prioritárias: usa-se a eficiência medida quando informada; caso contrário, a eficiência teórica de capacidade.',
      'Empréstimos e horas extras são estimativas de capacidade e precisam de análise de competências, máquinas, custos e autorização.',
      'Para leitura diária, use a data selecionada. Avalie a origem e a consistência dos registros antes de decidir.',
      `Origem dos registros: ${source}`,
      `Emissão do relatório: ${payload.generatedAt}`
    ];
    foot.forEach((t,i)=>{merge(summary,sm,`A${23+i}:H${23+i}`,23+i,1,23+i,8,t,i===2?13:20);sh[23+i]=i===3?45:31;});

    const lines=[];const lm=[];const lh={1:40,2:29,4:26,5:62};
    const headers=["FÁBRICA","PRODUTO / LINHA","SETOR","EFICIÊNCIA MEDIDA (%)","ÍNDICE DE CAPACIDADE (%)",
      "META DIÁRIA (UNIDADES)","PRODUÇÃO REALIZADA NO DIA","PRODUÇÃO MENSAL (UNIDADES)",
      "DIAS DISPONÍVEIS NO MÊS","DIAS PRODUTIVOS NO ANO","MINUTOS-HOMEM POR UNIDADE",
      "NECESSIDADE EXATA DE PESSOAS","NECESSIDADE ARREDONDADA","COLABORADORES PRESENTES","COLABORADORES CADASTRADOS",
      "ABSENTEÍSMO (%)","PESSOAS A SOLICITAR","PESSOAS CEDÍVEIS","EMPRÉSTIMO ESTIMADO",
      "HORA EXTRA (MINUTOS POR PESSOA)","AÇÃO INDICADA","EFETIVO FINAL ESTIMADO",
      "META MENSAL PROJETADA (UNIDADES)","META MENSAL ATENDIDA (%)","CARGA PLANEJADA (MIN-H/DIA)"];
    merge(lines,lm,'A1:Y1',1,1,1,25,'FACCHINI   |   DESEMPENHO POR PRODUTO E SETOR',17);
    merge(lines,lm,'A2:Y2',2,1,2,25,`${payload.factory}  •  ${payload.period}  •  extraído em ${payload.generatedAt}`,2);
    merge(lines,lm,'A4:Y4',4,1,4,25,'Células numéricas mantêm os valores utilizados no cálculo; filtros disponíveis no cabeçalho. Os apontamentos exigem validação de origem.',20);
    headers.forEach((h,i)=>set(lines,5,i+1,h,6));
    payload.rows.forEach((r,i)=>{
      const arr=[payload.factory,r.product,r.sector,r.measuredEfficiency===null?'—':r.measuredEfficiency,r.efficiency,r.goal,r.dailyProduced===null?'—':r.dailyProduced,r.monthProduction,r.availableDays,
        r.productiveDaysYTD,r.standardMinutes,r.requiredExact,r.required,r.present,r.registered,r.absenteeism,r.toRequest,
        r.toLend,r.borrowPossible,r.overtimeMinutes,r.recommendation,r.finalStaff];
      const row=6+i,alt=i%2===1;arr.forEach((value,col)=>set(lines,row,col+1,value,[3,4,15].includes(col)?(alt?16:15):typeof value==='number'?(alt?10:8):(alt?22:21)));
      // Formula e cache numerico: recalculo visivel sem depender do navegador.
      const projected=Math.max(0,Number(r.goal)||0)*Math.max(0,Number(r.availableDays)||0);
      const attainment=projected>0?Math.max(0,Number(r.monthProduction)||0)/projected*100:0;
      const workload=Math.max(0,Number(r.goal)||0)*Math.max(0,Number(r.standardMinutes)||0);
      set(lines,row,23,calcCell(`F${row}*I${row}`,projected,alt?10:8),alt?10:8);
      set(lines,row,24,calcCell(`IF(W${row}>0,H${row}/W${row}*100,0)`,attainment,alt?16:15),alt?16:15);
      set(lines,row,25,calcCell(`F${row}*K${row}`,workload,alt?10:8),alt?10:8);
      lh[row]=49;
    });

    const plan=[];const pm=[];const ph={1:40,2:30,4:31,5:53};
    merge(plan,pm,'A1:I1',1,1,1,9,'FACCHINI   |   PRIORIDADES PARA A GESTÃO',17);
    merge(plan,pm,'A2:I2',2,1,2,9,`Triagem das linhas por menor índice de capacidade — ${payload.factory}`,2);
    merge(plan,pm,'A4:I4',4,1,4,9,'As recomendações são propostas técnicas. Validar disponibilidade, competências, legislação e aprovação de recursos.',13);
    ["PRIORIDADE","PRODUTO","SETOR","ÍNDICE DE CAPACIDADE (%)","PRESENTES","NECESSÁRIOS","EMPRÉSTIMOS ESTIMADOS","HORA EXTRA (MINUTOS/PESSOA)","RECOMENDAÇÃO"].forEach((h,i)=>set(plan,5,i+1,h,6));
    payload.rows.slice().sort((a,b)=>a.efficiency-b.efficiency).forEach((r,i)=>{
      const row=6+i,alt=i%2===1;
      const vals=[r.efficiency<85?'Atenção':'Acompanhamento',r.product,r.sector,r.efficiency,r.present,r.required,r.borrowPossible,r.overtimeMinutes,r.recommendation];
      vals.forEach((v,j)=>set(plan,row,j+1,v,j===3?(alt?16:15):typeof v==='number'?(alt?10:8):(alt?22:21)));ph[row]=55;
    });

    const methods=[];const mm=[];const mh={1:40,2:28,4:30,5:34};
    merge(methods,mm,'A1:D1',1,1,1,4,'FACCHINI   |   METODOLOGIA E PREMISSAS',17);
    merge(methods,mm,'A2:D2',2,1,2,4,'Rastreabilidade dos cálculos e limites das recomendações',2);
    merge(methods,mm,'A4:D4',4,1,4,4,'CONSULTA TÉCNICA — NÃO SUBSTITUI HOMOLOGAÇÃO EM PRODUÇÃO',3);
    ['CRITÉRIO','FORMULAÇÃO / REGRA','INTERPRETAÇÃO','CUIDADOS PARA DECISÃO'].forEach((h,i)=>set(methods,5,i+1,h,6));
    const rules=[
      ['Carga de trabalho','Meta diária × minutos-homem por unidade','Carga total necessária em minutos-homem.','Confirmar tempo padrão e operação.'],
      ['Capacidade referencial','468 × 0,85 = 397,8 minutos-homem por pessoa','Capacidade teórica do turno em minutos-homem.','O tempo líquido não corresponde à permanência total.'],
      ['Efetivo necessário','Carga de trabalho ÷ 397,8','Arredondar para cima no planejamento.','Considerar limites de máquina, ferramental e competências.'],
      ['Índice de capacidade','85 × presentes ÷ necessidade exata','Índice de capacidade, não eficiência observada na máquina.','Não confundir com eficiência global dos equipamentos.'],
      ['Empréstimo','Saldo positivo em linhas doadoras após cobertura local','Primeira alternativa, na mesma fábrica.','Validar habilidade, deslocamento, segurança e supervisão.'],
      ['Hora extra','Carga residual ÷ (pessoas após empréstimos × 0,85)','Minutos adicionais por pessoa; triagem de 120 minutos.','Validar custos, legislação e autorização.'],
      ['Contratação','Avaliação qualitativa após insuficiência da contingência','Não há modelo estatístico de demanda recorrente.','Exige custo, orçamento, demanda, prazo e aprovação.'],
      ['Dados reportados',source,'Dados do estado atual e registros da fábrica selecionada.','Cenários e dados demonstrativos não constituem medições certificadas.'],
      ['Emissão',payload.generatedAt,'Data de preparação do arquivo.','Conferir data da fonte e período de referência.']
    ];
    rules.forEach((r,i)=>{const row=6+i;r.forEach((v,j)=>set(methods,row,j+1,v,i%2?22:21));mh[row]=74;});
    const workbook=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Resumo Executivo" sheetId="1" r:id="rId1"/><sheet name="Produtos e Setores" sheetId="2" r:id="rId2"/><sheet name="Plano de Ação" sheetId="3" r:id="rId3"/><sheet name="Metodologia" sheetId="4" r:id="rId4"/></sheets></workbook>`;
    const entries=[
      ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${[1,2,3,4].map(i=>`<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml',workbook],
      ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${[1,2,3,4].map(i=>`<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml',workbookStyles],
      ['xl/worksheets/sheet1.xml',makeStyledSheet({rows:summary,widths:[21,20,21,20,21,20,21,25],merges:sm,heights:sh})],
      ['xl/worksheets/sheet2.xml',makeStyledSheet({rows:lines,widths:[19,36,34,23,25,24,29,29,27,25,31,25,26,22,24,21,22,23,24,33,59,25,28,26,28],merges:lm,heights:lh,filterRow:5,frozenRows:5,efficiencyColumn:'E'})],
      ['xl/worksheets/sheet3.xml',makeStyledSheet({rows:plan,widths:[19,39,31,28,21,22,28,35,78],merges:pm,heights:ph,filterRow:5,frozenRows:5,efficiencyColumn:'D'})],
      ['xl/worksheets/sheet4.xml',makeStyledSheet({rows:methods,widths:[28,63,57,72],merges:mm,heights:mh,frozenRows:5})]
    ];
    return zipStore(entries);
  }


  function pdfPlainText(text) {
    // PDF Base-14 Helvetica com mapeamento WinAnsi; não embute ou distribui fontes.
    const special = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138, "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152, "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };
    let out = "";
    for (const character of String(text ?? "")) {
      const n = character.codePointAt(0);
      if (character === "\\" || character === "(" || character === ")") out += `\\${character}`;
      else if (n >= 32 && n <= 126) out += character;
      else if (n >= 160 && n <= 255) out += character;
      else if (Object.hasOwn(special, character)) out += String.fromCharCode(special[character]);
      else out += "?";
    }
    return out;
  }
  function pdfBytes(str) {
    const bytes = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i) & 255;
    return bytes;
  }
  function pdfEscape(str) { return pdfPlainText(str); }
  const pdfShort = (str, max = 28) => {
    const clean = String(str ?? "").replace(/\s+/g, " ").trim();
    return clean.length > max ? clean.slice(0, max - 1) + "…" : clean;
  };
  /* E006 - relatório executivo autocontido, A4 paisagem, leitura rápida e metodologia rastreável. */
  function makePdf(payload) {
    const W=842,H=595,L=34,R=34,content=W-L-R;
    const navy=[.088,.151,.243],red=[.890,0,.059],deep=[.15,.21,.30],muted=[.38,.45,.55],
          white=[1,1,1],pale=[.956,.969,.982],faint=[.985,.989,.995],
          green=[.047,.49,.35],yellow=[.78,.46,.11],line=[.86,.89,.93],blue=[.12,.33,.56];
    const pages=[];let ops=[],current=0,y=0;
    const rgb=c=>c.map(v=>(Number(v)).toFixed(3)).join(' ');
    const fill=(x,bottom,w,h,c)=>ops.push(`${rgb(c)} rg ${x.toFixed(2)} ${bottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    const rule=(x1,yy,x2,c=line,thick=.65)=>ops.push(`${rgb(c)} RG ${thick} w ${x1} ${yy} m ${x2} ${yy} l S`);
    const text=(x,yy,value,size=9,bold=false,color=deep)=>{
      ops.push(`${rgb(color)} rg BT /${bold?'B':'R'} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${yy.toFixed(2)} Tm (${pdfEscape(value)}) Tj ET`);
    };
    const fmtPct=v=>new Intl.NumberFormat('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}).format(Number(v)||0)+'%';
    const fmtInt=v=>Number(v||0).toLocaleString('pt-BR');
    const wordsByWidth=(value,width,size=9)=>{
      const max=Math.max(7,Math.floor(width/(size*.51)));
      const source=String(value??'').replace(/\s+/g,' ').trim();
      if(!source)return [''];
      const lines=[];let row='';
      for(let word of source.split(' ')){
        while(word.length>max){if(row){lines.push(row);row='';}lines.push(word.slice(0,max));word=word.slice(max);}
        const candidate=row?`${row} ${word}`:word;
        if(candidate.length>max&&row){lines.push(row);row=word;}else row=candidate;
      }
      if(row)lines.push(row);return lines;
    };
    function wrapped(x,top,value,width,opts={}){
      const size=opts.size??8.7,leading=opts.leading??12.2,color=opts.color??deep,limit=opts.limit??99;
      const arr=wordsByWidth(value,width,size);
      arr.slice(0,limit).forEach((t,i)=>text(x,top-i*leading,t,size,!!opts.bold,color));
      return top-Math.min(arr.length,limit)*leading;
    }
    function page(label){
      if(ops.length) pages.push(ops.join('\n'));
      ops=[]; current+=1;
      fill(0,0,W,H,white);
      fill(0,H-67,W,67,navy);fill(0,H-70,W,3,red);
      text(L,H-30,'FACCHINI  /  GESTÃO DE EFICIÊNCIA',15.2,true,white);
      text(L,H-50,label.toUpperCase(),8.2,false,[.78,.85,.92]);
      text(W-R-195,H-29,String(payload.factory).slice(0,29),11.5,true,white);
      text(W-R-195,H-48,String(payload.period).slice(0,33),8.5,false,[.82,.87,.94]);
      rule(L,42,W-R,line,.7);
      text(L,27,'Cálculos de capacidade sujeitos à validação gerencial e aos dados de origem.',7.5,false,muted);
      text(W-R-240,27,`Emissão: ${payload.generatedAt}`,7.5,false,muted);
      text(W-R-59,27,`Página ${current}`,7.5,true,muted);
      y=H-95;
    }
    function section(label,top){
      text(L,top,label,10.5,true,navy);rule(L,top-9,W-R,line,.8);return top-27;
    }
    function metric(x,top,title,value,tone=blue){
      const w=(content-3*10)/4;
      fill(x,top-67,w,67,pale);
      fill(x,top-3,w,3,tone);
      text(x+12,top-21,title.toUpperCase(),8.3,true,muted);
      text(x+12,top-49,value,value.length>16?13.5:19.3,true,navy);
    }
    page('Relatório gerencial  /  resumo executivo');
    text(L,y,'Desempenho consolidado',16.8,true,navy);
    text(L,y-19,'Indicadores, riscos e encaminhamentos para decisão gerencial. Cenários dependem da origem informada.',8.8,false,muted);
    const top=y-39, cw=(content-30)/4;
    metric(L,top,payload.summary.measuredCount?`Média medida (${payload.summary.measuredCount}/${payload.rows.length})`:'Índice de capacidade',payload.summary.hasRecords?fmtPct(payload.summary.averageEfficiency):'Sem dados',payload.summary.averageEfficiency<85?red:green);
    metric(L+cw+10,top,'Produção diária',`${payload.summary.dailyProduced===null?'—':fmtInt(payload.summary.dailyProduced)} / ${payload.summary.hasRecords?fmtInt(payload.summary.dailyPlanned):'—'}`,blue);
    metric(L+2*(cw+10),top,'Absenteísmo',fmtPct(payload.summary.absenteeism),payload.summary.absenteeism>5?red:yellow);
    metric(L+3*(cw+10),top,'Setores em atenção',fmtInt(payload.summary.attentionLines),red);
    y=top-98;
    y=section('QUADRO DE CAPACIDADE',y);
    const rowTop=y+4;
    const cap=[
      ['PRESENTES',fmtInt(payload.summary.presentEmployees)],['CADASTRADOS',fmtInt(payload.summary.registeredEmployees)],
      ['REFORÇOS CALCULADOS',fmtInt(payload.summary.employeesToRequest)],['POTENCIAL DE CESSÃO',fmtInt(payload.summary.employeesToLend)]
    ];
    cap.forEach((it,i)=>{const x=L+i*(cw+10);fill(x,rowTop-44,cw,45,faint);text(x+11,rowTop-12,it[0],7.5,true,muted);text(x+11,rowTop-33,it[1],15.5,true,navy);});
    y=rowTop-76;
    y=section('PRIORIDADES E ENCAMINHAMENTOS PARA DECISÃO',y);
    const priorities=[...payload.rows].sort((a,b)=>(a.measuredEfficiency??a.efficiency)-(b.measuredEfficiency??b.efficiency)).slice(0,3);
    if(!priorities.length){text(L,y,'Não há produtos disponíveis para a seleção atual.',10,false,muted);y-=22;}
    for(let i=0;i<priorities.length;i++){
      const item=priorities[i],h=48;
      fill(L,y-h+9,content,h-3,i%2?pale:faint);
      fill(L,y-h+9,4,h-3,(item.measuredEfficiency??item.efficiency)<85?red:green);
      const colW=content*.54;
      wrapped(L+13,y-7,item.product,colW-15,{size:9.2,bold:true,limit:1,leading:12});
      wrapped(L+13,y-22,`Setor: ${item.sector} | ${item.present}/${item.required} pessoas`,colW-15,{size:8.1,color:muted,limit:1});
      text(L+colW,y-11,`${item.measuredEfficiency===null?"Índice de capacidade":"Eficiência medida"}: ${fmtPct(item.measuredEfficiency??item.efficiency)}`,9.3,true,(item.measuredEfficiency??item.efficiency)<85?red:green);
      text(L+colW,y-27,`Ação a validar: ${pdfShort(item.recommendation,49)}`,8.0,false,muted);
      y-=h+2;
    }
    if(y>59){text(L,Math.max(60,y-3),'Decisões dependem de presença, habilitação, supervisão e aprovação. Não há autorização automática.',8.0,true,navy);}

    function matrixHeader(){
      const widths=[189,77,61,79,67,77,224],labels=[['PRODUTO','E SETOR'],['ÍNDICE','CAPACIDADE'],['META','DIÁRIA'],['PRODUÇÃO','NO DIA'],['PESSOAS','PRESENTES'],['PESSOAS','NECESSÁRIAS'],['RECOMENDAÇÃO DE CAPACIDADE']];
      let x=L;
      fill(L,y-37,content,38,navy);
      labels.forEach((arr,i)=>{arr.forEach((t,k)=>text(x+7,y-14-k*11,t,7.25,true,white));x+=widths[i];});
      y-=43;
      return widths;
    }
    page('Produtos e setores  /  análise detalhada');
    text(L,y,'Comparativo por tipo de produto',15.2,true,navy);y-=33;
    let widths=matrixHeader();
    const drawMatrixRow=(row,i)=>{
      const h=68,x=[L];widths.forEach(w=>x.push(x.at(-1)+w));
      fill(L,y-h+3,content,h,i%2?pale:faint);
      fill(L,y-h+3,3,h,row.efficiency<85?red:green);
      wrapped(x[0]+9,y-14,row.product,widths[0]-18,{size:8.7,bold:true,limit:2,leading:11});
      wrapped(x[0]+9,y-43,row.sector+(row.measuredEfficiency===null?'':` · Medida ${fmtPct(row.measuredEfficiency)}`),widths[0]-18,{size:7.6,color:muted,limit:2,leading:10});
      text(x[1]+7,y-25,fmtPct(row.efficiency),10,true,row.efficiency<85?red:green);
      text(x[2]+8,y-25,fmtInt(row.goal),9.5,true,navy);
      text(x[3]+8,y-25,row.dailyProduced===null?'—':fmtInt(row.dailyProduced),9.5,true,navy);
      text(x[4]+9,y-25,fmtInt(row.present),9.5,true,navy);
      text(x[5]+9,y-25,fmtInt(row.required),9.5,true,navy);
      wrapped(x[6]+7,y-13,row.recommendation,widths[6]-14,{size:8.1,leading:12,color:deep,limit:4});
      rule(L,y-h+2,W-R,line,.5);y-=h;
    };
    payload.rows.forEach((row,i)=>{
      if(y<126){page('Produtos e setores  /  continuação');text(L,y,'Comparativo por tipo de produto',15.2,true,navy);y-=33;widths=matrixHeader();}
      drawMatrixRow(row,i);
    });
    page('Metodologia  /  premissas e limites');
    text(L,y,'Como interpretar os indicadores',15.2,true,navy);y-=34;
    const notes=[
      ['Carga de trabalho','Meta diária × tempo padrão, em minutos-homem por unidade.'],
      ['Capacidade referencial','468 minutos líquidos por turno × 0,85 = 397,8 minutos-homem por colaborador.'],
      ['Equipe necessária','Carga de trabalho ÷ 397,8, com arredondamento para cima no planejamento.'],
      ['Índice de capacidade','85 × equipe presente ÷ necessidade exata da meta. Não representa eficiência medida de máquina.'],
      ['Primeiro: empréstimo','Verificar excedentes inteiros na fábrica e confirmar habilitação, disponibilidade e supervisão.'],
      ['Segundo: hora extra','Minutos adicionais por pessoa = carga residual ÷ (pessoas após empréstimo × 0,85).'],
      ['Terceiro: contratação','Avaliação estrutural apenas após verificar insuficiência das alternativas e demanda futura.'],
      ['Limitação trabalhista','A referência de 120 minutos de hora extra por pessoa é ilustrativa, sem autorização de uso.'],
      ['Fonte e qualidade',`${payload.dataOrigin} Confira se cada registro é ilustrativo, calculado ou medido e seu período.`]
    ];
    for(const [i,item] of notes.entries()){
      const h=42;
      if(y-h<66){page('Metodologia  /  continuação');y=H-94;}
      fill(L,y-h+5,content,h-4,i%2?pale:faint);
      text(L+12,y-13,item[0],9.2,true,navy);
      wrapped(L+212,y-13,item[1],content-225,{size:8.6,leading:12,limit:2,color:muted});
      y-=h;
    }
    pages.push(ops.join('\n'));

    const object=[null,'<< /Type /Catalog /Pages 2 0 R >>','',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    const refs=[];
    pages.forEach((body,i)=>{
      const id=5+2*i,contentId=id+1; refs.push(`${id} 0 R`);
      object[id]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${contentId} 0 R >>`;
      const stream=pdfBytes(body);object[contentId]=concatBytes([textBytes(`<< /Length ${stream.length} >>\nstream\n`),stream,textBytes('\nendstream')]);
    });
    object[2]=`<< /Type /Pages /Kids [${refs.join(' ')}] /Count ${pages.length} >>`;
    const output=[textBytes('%PDF-1.4\n%FACCHINI\n')],offsets=[0];let position=output[0].length;
    for(let id=1;id<object.length;id++){
      offsets[id]=position;
      const chunk=concatBytes([textBytes(`${id} 0 obj\n`),typeof object[id]==='string'?pdfBytes(object[id]):object[id],textBytes('\nendobj\n')]);
      output.push(chunk);position+=chunk.length;
    }
    let xref=`xref\n0 ${object.length}\n0000000000 65535 f \n`;
    for(let id=1;id<object.length;id++)xref+=`${String(offsets[id]).padStart(10,'0')} 00000 n \n`;
    output.push(textBytes(xref+`trailer\n<< /Size ${object.length} /Root 1 0 R >>\nstartxref\n${position}\n%%EOF\n`));
    return concatBytes(output);
  }

  function downloadFile(bytes, name, mime) {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    // Mantem o link no DOM ate a requisicao de download ter sido processada.
    window.setTimeout(() => { anchor.remove(); URL.revokeObjectURL(url); }, 90000);
  }
  root.EfficiencyReports = Object.freeze({
    makeXlsx,
    makePdf,
    downloadExcel: (payload, name) => downloadFile(makeXlsx(payload), name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    downloadPdf: (payload, name) => downloadFile(makePdf(payload), name, "application/pdf")
  });
})(typeof window === "undefined" ? globalThis : window);
