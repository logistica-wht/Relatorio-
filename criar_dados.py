import openpyxl, sys
from openpyxl.styles import Font, PatternFill, Alignment
R = ['Fecha','Numero de la Reserva','Agente de Carga','Almacén de Contenedor','Contenedor','Tara','Lacre','Inspector Lacre',
 'Puerto de Embarque','Puerto de Desembarque','Retirada de Contenedor','Puerto de Transferencia','Full Containers','Proforma','Cliente','Invoice','Exportador','Cidad / Estado / País',
 'Transportista','Ordem de Recojo','Placa Cavalo','Placa Carreta','Conductor','Asistente','Compañía Asistente','Conferente','Compañía Conferente','Apilador','Compañía Apilador',
 'Ciudad / Estado / País','Hora Início','Hora Termino']
I = ['Factura Fiscal','Item','Cantidad','Embalaje','Volume','Peso Bruto','Valor R$']
wb = openpyxl.Workbook(); s = wb.active; s.title = 'Dados'
for r in R: s.append([r, None])
s.append([]); s.append(I)
for c in s['A'][:len(R)] + s[s.max_row]: c.font = Font(bold=True); c.fill = PatternFill('solid', fgColor='DCE6F2')
for r in s.iter_rows(min_row=1, max_row=len(R)+22, max_col=7):
    for c in r: c.number_format = '@'; c.alignment = Alignment(horizontal='left')
for k, w in zip('ABCDEFG', [28, 36, 14, 14, 12, 14, 16]): s.column_dimensions[k].width = w
wb.save(sys.argv[1] + '/dados.xlsx')
open(sys.argv[1] + '/dados.txt', 'w', encoding='utf-8-sig').write(''.join(r + ': \r\n' for r in R) + '\r\n' + '\t'.join(I) + '\r\n')
