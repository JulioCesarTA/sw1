import {
  Component, Input, OnInit, OnDestroy, inject, signal, computed,
  ViewChild, ElementRef, afterRender, HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { CdkDragDrop, CdkDragEnd, DragDropModule } from '@angular/cdk/drag-drop';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { WorkflowCollaborationService, WorkflowStageLock } from '../../core/services/workflow-collaboration.service';

// ─────────────────────────── domain types ────────────────────────────────────

type FieldType = 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'DATE' | 'SELECT' | 'CHECKBOX' | 'RADIO' | 'FILE';
type NodeVisualType = 'start' | 'process' | 'decision' | 'end' | 'fork' | 'join' | 'loop';
type FlowType = 'SECUENCIAL' | 'ALTERNATIVO' | 'ITERATIVO' | 'PARALELO';
type ForwardMode = 'all' | 'selected' | 'files-only' | 'none';

interface FormField {
  id: string;
  label: string;
  name: string;
  type: FieldType;
  placeholder?: string;
  options?: string[];
  isRequired: boolean;
  order: number;
}

interface FormDefinition {
  id?: string;
  stageId: string;
  title: string;
  fields: FormField[];
}

interface ForwardConfig {
  mode: ForwardMode;
  fieldNames: string[];
  includeFiles: boolean;
}

interface Stage {
  id: string;
  workflowId: string;
  name: string;
  description?: string;
  order: number;
  responsibleRole?: string;
  responsibleDepartmentId?: string;
  responsibleDepartmentName?: string;
  flowType?: FlowType;
  requiresApproval: boolean;
  requiresForm: boolean;
  requiresFile?: boolean;
  slaHours: number;
  nodeType?: NodeVisualType | string;
  isConditional?: boolean;
  condition?: string;
  trueLabel?: string;
  falseLabel?: string;
  posX?: number;
  posY?: number;
  formDefinition?: FormDefinition;
}

interface Transition {
  id: string;
  workflowId: string;
  fromStageId: string;
  toStageId: string;
  name: string;
  condition?: string;
  forwardConfig?: ForwardConfig;
}

interface Workflow {
  id: string;
  name: string;
  description?: string;
  companyId?: string;
  companyName?: string;
  isActive: boolean;
  stages: Stage[];
  transitions: Transition[];
}

interface Department {
  id: string;
  companyId: string;
  name: string;
  isActive?: boolean;
  active?: boolean;
}

interface JobRole {
  id: string;
  departmentId: string;
  name: string;
  isActive?: boolean;
  active?: boolean;
}

interface StageEditForm {
  name: string;
  description: string;
  nodeType: string;
  responsibleDepartmentId: string;
  responsibleJobRoleId: string;
  flowType: string;
  slaHours: number;
  requiresApproval: boolean;
  requiresForm: boolean;
  requiresFile: boolean;
  isConditional: boolean;
  condition: string;
  trueLabel: string;
  falseLabel: string;
  formTitle: string;
  formFields: FormField[];
}

interface SvgConnection {
  transitionId: string;
  path: string;
  label: string;
  labelX: number;
  labelY: number;
  selected: boolean;
  color: string;
}

interface WorkySuggestion {
  id: string;
  message: string;
  reason: string;
  priority: 'high' | 'medium' | 'low';
  actions: any[];
}

interface WorkyAssistantResponse {
  assistantName: string;
  summary: string;
  suggestions: WorkySuggestion[];
}

// ─────────────────────────── component ───────────────────────────────────────

@Component({
  selector: 'app-workflow-editor',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    MatButtonModule, MatCardModule, MatChipsModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatProgressSpinnerModule,
    MatSelectModule, MatSlideToggleModule, MatSnackBarModule,
    MatTooltipModule, MatCheckboxModule, DragDropModule
  ],
  template: `
<div class="editor-page" [class.connecting-mode]="connectingFromId()">

  <!-- ── Header ─────────────────────────────────────────────────────── -->
  <div class="editor-header">
    <button mat-icon-button (click)="goBack()"><mat-icon>arrow_back</mat-icon></button>
    <div class="header-copy">
      <p class="eyebrow">Workflow</p>
      <h2>{{ workflow()?.name || 'Cargando...' }}</h2>
      <span>Editor visual por carriles</span>
    </div>
    <div class="header-actions">
      @if (connectingFromId()) {
        <div class="connect-hint">
          <mat-icon>cable</mat-icon>
          @if (connectingLabel()) {
            Rama <strong style="color:#a5b4fc">"{{ connectingLabel() }}"</strong> →
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>DescripciÃ³n</mat-label>
            <textarea matInput rows="2" [(ngModel)]="editForm.description"></textarea>
          </mat-form-field>
          }
          Haz clic en la etapa destino · <button mat-button (click)="cancelConnect()">Cancelar</button>
        </div>
      } @else {
        <button mat-stroked-button (click)="openNewStage()">
          <mat-icon>add</mat-icon> Nueva etapa
        </button>
        <button mat-flat-button color="primary" (click)="load()">
          <mat-icon>refresh</mat-icon> Recargar
        </button>
      }
    </div>
  </div>

  @if (loading()) {
    <div class="loading-center"><mat-spinner /></div>
  } @else if (workflow()) {
    <div class="editor-layout">

      <!-- ── Canvas ───────────────────────────────────────────────── -->
      <section class="board-card">
        <div class="board-toolbar">
          <div>
            <h3>Diagrama por carriles</h3>
            <p>
              Clic en etapa para editarla ·
              Clic en <mat-icon style="font-size:13px;vertical-align:middle">add_link</mat-icon>
              para conectar ·
              Clic en flecha para configurar el flujo de datos
            </p>
          </div>
          <div class="legend">
            <span class="leg-item start-dot">Inicio</span>
            <span class="leg-item process-dot">Proceso</span>
            <span class="leg-item decision-dot">Decisión</span>
            <span class="leg-item end-dot">Fin</span>
            <span class="leg-item fork-dot">Bifurc/Unión</span>
            <span class="leg-item loop-dot">Iteración</span>
            <span class="leg-item iterative-dot">Iterativo</span>
          </div>
        </div>

        <!-- Board wrap -->
        <div class="board-wrap" #boardWrap
             (mousemove)="onMouseMove($event)"
             (mouseup)="onMouseUp($event)"
             (mouseleave)="onMouseUp($event)"
             (click)="onBoardClick($event)">

          <!-- SVG overlay for connections -->
          <svg class="connections-svg"
               [attr.width]="svgW() || 2000"
               [attr.height]="svgH() || 2000"
               style="pointer-events:none; overflow:visible">
            <defs>
              <marker id="arr-default" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#1e293b"/>
              </marker>
              <marker id="arr-selected" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#4f46e5"/>
              </marker>
              <marker id="arr-true" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#16a34a"/>
              </marker>
              <marker id="arr-false" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#ea580c"/>
              </marker>
              <marker id="arr-draft" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#4f46e5"/>
              </marker>
              <marker id="arr-iterative" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                <polygon points="0 0,10 4,0 8" fill="#7c3aed"/>
              </marker>
            </defs>

            <!-- Existing transitions -->
            @for (conn of svgConnections(); track conn.transitionId) {
              <!-- Invisible wider hit area -->
              <path [attr.d]="conn.path"
                    stroke="transparent" stroke-width="16" fill="none"
                    style="pointer-events:stroke; cursor:pointer"
                    (click)="$event.stopPropagation(); selectTransitionById(conn.transitionId)" />
              <!-- Visible line -->
              <path [attr.d]="conn.path"
                    [attr.stroke]="conn.selected ? '#4f46e5' : conn.color"
                    [attr.stroke-width]="conn.selected ? 2.5 : 1.8"
                    fill="none"
                    [attr.marker-end]="'url(#arr-' + (conn.selected ? 'selected' : markerSuffix(conn.color)) + ')'"
                    style="pointer-events:none" />
              <!-- Label -->
              @if (conn.label) {
                <g style="pointer-events:stroke; cursor:pointer"
                   (click)="$event.stopPropagation(); selectTransitionById(conn.transitionId)">
                  <rect [attr.x]="conn.labelX - 30" [attr.y]="conn.labelY - 10"
                        width="60" height="20" rx="10"
                        [attr.fill]="conn.selected ? '#eef2ff' : '#fff'"
                        [attr.stroke]="conn.selected ? '#4f46e5' : conn.color"
                        stroke-width="1.2" />
                  <text [attr.x]="conn.labelX" [attr.y]="conn.labelY + 4"
                        text-anchor="middle" font-size="10" font-family="system-ui,sans-serif"
                        [attr.fill]="conn.selected ? '#4f46e5' : '#475569'">
                    {{ conn.label | slice:0:10 }}
                  </text>
                </g>
              }
            }

            <!-- In-progress connection line while user draws -->
            @if (inProgressPath()) {
              <path [attr.d]="inProgressPath()"
                    stroke="#4f46e5" stroke-width="2"
                    stroke-dasharray="6 4"
                    fill="none"
                    marker-end="url(#arr-draft)"
                    style="pointer-events:none; opacity:.75" />
            }
          </svg>

          <!-- Free canvas: lane stripes (background) + absolute nodes -->
          <div class="free-canvas" #lanesGrid
               [style.width.px]="canvasW()"
               [style.height.px]="canvasH()">

            <!-- Lane stripe backgrounds -->
            @for (lane of lanes(); track lane; let li = $index) {
              <div class="lane-stripe"
                   [style.left.px]="li * (LANE_W + LANE_GAP)"
                   [style.width.px]="LANE_W"
                   [style.--lane-color]="laneColor(lane)">
                <div class="lane-stripe-header">
                  <span>{{ departmentLabel(lane) }}</span>
                  <strong>{{ laneStages(lane).length }}</strong>
                </div>
              </div>
            }

            <!-- Free-positioned stage nodes — Tailwind puro -->
            @for (stage of allStages(); track stage.id) {

              @if (nodeType(stage) === 'start') {
                <!-- ═══ START — círculo sólido negro (UML nodo inicial) ═══ -->
                <div class="absolute z-[3] flex flex-col items-center gap-1.5 group"
                     style="cursor:pointer"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape w-14 h-14 rounded-full bg-slate-800 shadow-md"
                       [class.ring-2]="selectedStage()?.id === stage.id"
                       [class.ring-indigo-500]="selectedStage()?.id === stage.id"
                       [class.ring-offset-2]="selectedStage()?.id === stage.id">
                  </div>
                  <span class="text-[11px] font-bold text-slate-800 text-center max-w-[110px] leading-tight break-words">{{ stage.name }}</span>
                  @if (!connectingFromId() && canAddOutgoing(stage)) {
                    <button class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded border-none bg-transparent flex items-center justify-center text-slate-400 hover:text-indigo-600 cursor-pointer p-0 transition-opacity"
                            (click)="$event.stopPropagation(); startConnect(stage)" matTooltip="Conectar">
                      <mat-icon style="font-size:16px;width:16px;height:16px">add_link</mat-icon>
                    </button>
                  }
                </div>

              } @else if (nodeType(stage) === 'end') {
                <!-- ═══ END — bullseye negro (UML nodo final) ═══ -->
                <div class="absolute z-[3] flex flex-col items-center gap-1.5 group"
                     style="cursor:pointer"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape w-14 h-14 rounded-full border-4 border-slate-800 flex items-center justify-center shadow-md"
                       [class.ring-2]="selectedStage()?.id === stage.id"
                       [class.ring-indigo-500]="selectedStage()?.id === stage.id"
                       [class.ring-offset-2]="selectedStage()?.id === stage.id">
                    <div class="w-9 h-9 rounded-full bg-slate-800"></div>
                  </div>
                  <span class="text-[11px] font-bold text-slate-800 text-center max-w-[110px] leading-tight break-words">{{ stage.name }}</span>
                  @if (!connectingFromId() && canAddOutgoing(stage)) {
                    <button class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded border-none bg-transparent flex items-center justify-center text-slate-400 hover:text-indigo-600 cursor-pointer p-0 transition-opacity"
                            (click)="$event.stopPropagation(); startConnect(stage)" matTooltip="Conectar">
                      <mat-icon style="font-size:16px;width:16px;height:16px">add_link</mat-icon>
                    </button>
                  }
                </div>

              } @else if (nodeType(stage) === 'decision') {
                <!-- ═══ DECISION — diamante ámbar (UML decisión) ═══ -->
                <div class="absolute z-[3] flex flex-col items-center gap-2"
                     style="cursor:pointer"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape w-24 h-24 bg-amber-50 border-[2.5px] border-amber-600 rotate-45 rounded-xl flex items-center justify-center shadow-md"
                       [class.ring-2]="selectedStage()?.id === stage.id"
                       [class.ring-indigo-500]="selectedStage()?.id === stage.id"
                       [class.ring-offset-4]="selectedStage()?.id === stage.id">
                    <div class="-rotate-45 text-center p-1" style="width:68px">
                      <span class="text-[11px] font-bold text-amber-900 block break-words leading-tight">{{ stage.name }}</span>
                    </div>
                  </div>
                  <div class="flex justify-between w-28 -mt-1">
                    @if (!connectingFromId()) {
                      <!-- Botón [sí]: solo si no existe ya esa rama -->
                      @if (!hasOutgoingLabel(stage.id, stage.trueLabel || 'Sí')) {
                        <button class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border border-dashed border-green-400 bg-green-50 text-green-700 hover:bg-green-100 cursor-pointer"
                                (click)="$event.stopPropagation(); startConnect(stage, stage.trueLabel || 'Sí')" matTooltip="Rama Sí">
                          <mat-icon style="font-size:11px;width:11px;height:11px">check</mat-icon>{{ stage.trueLabel || 'Sí' }}
                        </button>
                      } @else {
                        <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-600">
                          <mat-icon style="font-size:11px;width:11px;height:11px">check_circle</mat-icon>{{ stage.trueLabel || 'Sí' }}
                        </span>
                      }
                      <!-- Botón [no]: solo si no existe ya esa rama -->
                      @if (!hasOutgoingLabel(stage.id, stage.falseLabel || 'No')) {
                        <button class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border border-dashed border-red-400 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                                (click)="$event.stopPropagation(); startConnect(stage, stage.falseLabel || 'No')" matTooltip="Rama No">
                          {{ stage.falseLabel || 'No' }}<mat-icon style="font-size:11px;width:11px;height:11px">close</mat-icon>
                        </button>
                      } @else {
                        <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-500">
                          {{ stage.falseLabel || 'No' }}<mat-icon style="font-size:11px;width:11px;height:11px">check_circle</mat-icon>
                        </span>
                      }
                    } @else {
                      <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                        <mat-icon style="font-size:11px;width:11px;height:11px">check</mat-icon>{{ stage.trueLabel || 'Sí' }}
                      </span>
                      <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-600">
                        {{ stage.falseLabel || 'No' }}<mat-icon style="font-size:11px;width:11px;height:11px">close</mat-icon>
                      </span>
                    }
                  </div>
                  <span class="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">{{ stage.slaHours }}h</span>
                </div>

              } @else if (nodeType(stage) === 'loop') {
                <!-- ═══ ITERACIÓN — rectángulo naranja (UML loop) ═══ -->
                <div class="absolute z-[3] w-52 bg-white border border-orange-200 border-l-4 border-l-orange-500 rounded-2xl p-3 shadow-sm group hover:-translate-y-px hover:shadow-md transition-all"
                     style="cursor:pointer;box-sizing:border-box"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.ring-2]="selectedStage()?.id === stage.id"
                     [class.ring-orange-400]="selectedStage()?.id === stage.id"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [class.cursor-not-allowed]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape flex items-center gap-1.5 mb-2">
                    <span class="text-[10px] font-bold text-slate-400">#{{ stage.order }}</span>
                    <div class="w-5 h-5 rounded bg-orange-100 grid place-items-center flex-shrink-0">
                      <mat-icon class="text-orange-500" style="font-size:13px;width:13px;height:13px">autorenew</mat-icon>
                    </div>
                    <span class="text-[9px] font-bold tracking-wider text-orange-400 uppercase flex-1">Iteración</span>
                  </div>
                  <strong class="block text-sm font-semibold text-slate-900 mb-0.5">{{ stage.name }}</strong>
                  <p class="text-[11px] text-slate-400 m-0 mb-2 leading-snug">{{ stage.condition || 'Sin condición de loop' }}</p>
                  <div class="flex flex-wrap gap-1 items-center">
                    @if (!hasOutgoingLabel(stage.id, stage.trueLabel || 'Repetir')) {
                      <button class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border border-dashed border-purple-400 bg-purple-50 text-purple-700 hover:bg-purple-100 cursor-pointer"
                              (click)="$event.stopPropagation(); startConnect(stage, stage.trueLabel || 'Repetir')" matTooltip="Rama Repetir (loop back)">
                        <mat-icon style="font-size:11px;width:11px;height:11px">autorenew</mat-icon>{{ stage.trueLabel || 'Repetir' }}
                      </button>
                    } @else {
                      <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-600">
                        <mat-icon style="font-size:11px;width:11px;height:11px">check_circle</mat-icon>{{ stage.trueLabel || 'Repetir' }}
                      </span>
                    }
                    @if (!hasOutgoingLabel(stage.id, stage.falseLabel || 'Salir')) {
                      <button class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border border-dashed border-orange-400 bg-orange-50 text-orange-600 hover:bg-orange-100 cursor-pointer"
                              (click)="$event.stopPropagation(); startConnect(stage, stage.falseLabel || 'Salir')" matTooltip="Rama Salir (exit loop)">
                        {{ stage.falseLabel || 'Salir' }}<mat-icon style="font-size:11px;width:11px;height:11px">exit_to_app</mat-icon>
                      </button>
                    } @else {
                      <span class="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-500">
                        {{ stage.falseLabel || 'Salir' }}<mat-icon style="font-size:11px;width:11px;height:11px">check_circle</mat-icon>
                      </span>
                    }
                  </div>
                </div>

              } @else if (nodeType(stage) === 'fork' || nodeType(stage) === 'join') {
                <!-- ═══ BIFURCACIÓN / UNIÓN — barra gruesa negra (UML fork/join) ═══ -->
                <div class="absolute z-[3] flex flex-col items-center gap-1 group"
                     style="cursor:pointer"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape w-36 h-2.5 bg-slate-800 rounded-sm"
                       [class.ring-2]="selectedStage()?.id === stage.id"
                       [class.ring-indigo-500]="selectedStage()?.id === stage.id"
                       [class.ring-offset-2]="selectedStage()?.id === stage.id">
                  </div>
                  <span class="text-[10px] font-bold text-slate-700">{{ nodeType(stage) === 'fork' ? 'Bifurcación' : 'Unión' }}</span>
                  <span class="text-[11px] text-slate-500 text-center max-w-[144px] leading-tight">{{ stage.name }}</span>
                  @if (!connectingFromId() && canAddOutgoing(stage)) {
                    <button class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded border-none bg-transparent flex items-center justify-center text-slate-400 hover:text-indigo-600 cursor-pointer p-0 transition-opacity"
                            (click)="$event.stopPropagation(); startConnect(stage)" matTooltip="Conectar">
                      <mat-icon style="font-size:16px;width:16px;height:16px">add_link</mat-icon>
                    </button>
                  }
                </div>

              } @else {
                <!-- ═══ PROCESS — rectángulo redondeado (UML actividad) ═══ -->
                <div class="absolute z-[3] w-52 bg-white border border-slate-200 border-l-4 border-l-blue-600 rounded-2xl p-3 shadow-sm group hover:-translate-y-px hover:shadow-md transition-all"
                     style="cursor:pointer;box-sizing:border-box"
                     [attr.data-stage-id]="stage.id"
                     [style.left.px]="stagePos(stage.id).x"
                     [style.top.px]="stagePos(stage.id).y"
                     [class.ring-2]="selectedStage()?.id === stage.id"
                     [class.ring-indigo-500]="selectedStage()?.id === stage.id"
                     [class.opacity-60]="isStageLockedByOther(stage.id)"
                     [class.cursor-not-allowed]="isStageLockedByOther(stage.id)"
                     [attr.title]="stageLockTitle(stage.id) || null"
                     (mousedown)="onNodeMouseDown(stage, $event)"
                     (click)="$event.stopPropagation(); onStageClick(stage)">
                  <div class="uml-shape flex items-center gap-1.5 mb-2">
                    <span class="text-[10px] font-bold text-slate-400">#{{ stage.order }}</span>
                    <div class="w-5 h-5 rounded bg-blue-100 grid place-items-center flex-shrink-0">
                      <mat-icon class="text-blue-600" style="font-size:13px;width:13px;height:13px">settings</mat-icon>
                    </div>
                    <span class="text-[9px] font-bold tracking-wider text-slate-400 uppercase flex-1">Proceso</span>
                    @if (!connectingFromId() && canAddOutgoing(stage)) {
                      <button class="opacity-0 group-hover:opacity-100 w-6 h-6 rounded border-none bg-transparent flex items-center justify-center text-slate-400 hover:text-indigo-600 cursor-pointer p-0 transition-opacity ml-auto"
                              (click)="$event.stopPropagation(); startConnect(stage)" matTooltip="Conectar">
                        <mat-icon style="font-size:16px;width:16px;height:16px">add_link</mat-icon>
                      </button>
                    }
                  </div>
                  <strong class="block text-sm font-semibold text-slate-900 mb-0.5">{{ stage.name }}</strong>
                  <p class="text-[11px] text-slate-400 m-0 mb-2 leading-snug">{{ stage.description || 'Sin descripción' }}</p>
                  <div class="flex flex-wrap gap-1 items-center">
                    @if (stage.requiresApproval) {
                      <span class="w-5 h-5 rounded bg-slate-100 grid place-items-center text-slate-500" matTooltip="Aprobación">
                        <mat-icon style="font-size:12px;width:12px;height:12px">verified</mat-icon>
                      </span>
                    }
                    @if (stage.requiresForm) {
                      <span class="w-5 h-5 rounded bg-slate-100 grid place-items-center text-slate-500" matTooltip="Formulario">
                        <mat-icon style="font-size:12px;width:12px;height:12px">article</mat-icon>
                      </span>
                    }
                    @if (stage.requiresFile) {
                      <span class="w-5 h-5 rounded bg-slate-100 grid place-items-center text-slate-500" matTooltip="Archivo">
                        <mat-icon style="font-size:12px;width:12px;height:12px">attach_file</mat-icon>
                      </span>
                    }
                    <span class="ml-auto text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">{{ stage.slaHours }}h SLA</span>
                  </div>
                </div>
              }
            }
            <!-- /allStages loop -->

          </div><!-- /free-canvas -->
        </div><!-- /board-wrap -->
      </section>

      <!-- ── Inspector + IA ──────────────────────────────────────────── -->
      <aside class="inspector-card">

        <!-- Tabs -->
        <div class="panel-tabs">
          <button class="panel-tab" [class.active]="aiTab() === 'inspector'"
                  (click)="aiTab.set('inspector')">
            <mat-icon>tune</mat-icon> Inspector
          </button>
          <button class="panel-tab" [class.active]="aiTab() === 'worky'"
                  [disabled]="!auth.isAdmin()"
                  [matTooltip]="auth.isAdmin() ? 'Asistente contextual Worky' : 'Solo administradores pueden usar Worky'"
                  (click)="openWorkyTab()">
            <mat-icon>smart_toy</mat-icon> Worky
          </button>
          <button class="panel-tab" [class.active]="aiTab() === 'create'"
                  [disabled]="!auth.isAdmin()"
                  [matTooltip]="auth.isAdmin() ? 'Generar workflow con IA' : 'Solo administradores pueden usar la IA'"
                  (click)="openAiCreateTab()">
            <mat-icon>auto_fix_high</mat-icon> Generar workflow con IA
          </button>
          <button class="panel-tab" [class.active]="aiTab() === 'analyze'"
                  [disabled]="!auth.isAdmin()"
                  [matTooltip]="auth.isAdmin() ? 'Analizar workflow' : 'Solo administradores pueden usar el análisis con IA'"
                  (click)="openAiAnalyzeTab()">
            <mat-icon>insights</mat-icon> Análisis
          </button>
        </div>

        <!-- ── IA: Crear con texto ──────────────────────────────────── -->
        @if (aiTab() === 'create') {
          <div class="ai-panel">
            <div class="ai-panel-intro">
              <mat-icon>auto_fix_high</mat-icon>
              <div>
                <strong>Generar workflow con IA</strong>
                <p>Describe el proceso completo o los cambios que quieres modelar en lenguaje natural.</p>
              </div>
            </div>

            <div class="ai-examples">
              <span class="ai-ex-label">Ejemplos:</span>
              <button class="ai-ex-chip" (click)="loadWorkflowIaExample()">Workflow completo</button>
              <button class="ai-ex-chip" (click)="aiCommand = 'Crea un nodo llamado Revision Legal de tipo proceso con descripcion Verificar documentos legales'">Crear nodo</button>
              <button class="ai-ex-chip" (click)="aiCommand = 'Conecta Etapa 1 con Etapa 2'">Conectar</button>
            </div>

            <div class="ai-brief-card">
              <div class="ai-brief-header">
                <mat-icon>article</mat-icon>
                <strong>Ejemplo de prompt</strong>
              </div>
              <p>Puedes pedirle que genere un flujo completo indicando nombre, departamentos, decisiones y cierre.</p>
              <button mat-stroked-button class="full-width" (click)="loadWorkflowIaExample()">
                <mat-icon>content_paste</mat-icon> Cargar ejemplo "Mantenimiento de medidor"
              </button>
            </div>

            <mat-form-field appearance="outline" class="full-width" style="margin-top:8px">
              <mat-label>Describe el workflow que quieres generar</mat-label>
              <textarea matInput rows="4" [(ngModel)]="aiCommand"
                        placeholder="Ej: Genera el workflow Mantenimiento de medidor con atencion al cliente, legal y mantenimiento..."
                        (keydown.control.enter)="sendAiCommand()"></textarea>
            </mat-form-field>

            <button mat-flat-button color="primary" class="full-width"
                    [disabled]="!aiCommand.trim() || aiLoading()"
                    (click)="sendAiCommand()">
              @if (aiLoading()) {
                <mat-spinner diameter="18" style="display:inline-block;margin-right:6px"></mat-spinner> Procesando...
              } @else {
                <mat-icon>send</mat-icon> Enviar (Ctrl+Enter)
              }
            </button>

            @if (aiResponse()) {
              <div class="ai-response-card">
                <div class="ai-response-header">
                  <mat-icon>smart_toy</mat-icon>
                  <strong>Respuesta de IA</strong>
                </div>
                <p class="ai-interpretation">{{ aiResponse().interpretation }}</p>
                @if (aiResponse().changes) {
                  <p class="ai-changes">{{ aiResponse().changes }}</p>
                }
                @if (aiResponse().actions?.length > 0) {
                  <div class="ai-actions-preview">
                    @for (action of aiResponse().actions; track $index) {
                      <div class="ai-action-row">
                        <mat-icon class="ai-action-icon">{{ aiActionIcon(action.type) }}</mat-icon>
                        <span>{{ aiActionLabel(action) }}</span>
                      </div>
                    }
                  </div>
                  <div class="ai-response-btns">
                    <button mat-button (click)="aiResponse.set(null); aiCommand = ''">Cancelar</button>
                    <button mat-flat-button color="primary" [disabled]="aiLoading()" (click)="executeAiActions()">
                      <mat-icon>check</mat-icon> Aplicar
                    </button>
                  </div>
                }
              </div>
            }

            @if (aiHistory().length > 0) {
              <div class="ai-history">
                <div class="ai-history-header">
                  <span>Historial</span>
                  <button mat-icon-button (click)="clearAiHistory()" matTooltip="Limpiar historial">
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
                @for (msg of aiHistory(); track $index) {
                  <div class="ai-hist-msg" [class.ai-hist-user]="msg.role === 'user'" [class.ai-hist-ai]="msg.role === 'assistant'">
                    <mat-icon>{{ msg.role === 'user' ? 'person' : 'smart_toy' }}</mat-icon>
                    <span>{{ msg.content | slice:0:120 }}{{ msg.content.length > 120 ? '…' : '' }}</span>
                  </div>
                }
              </div>
            }
          </div>
        } @else if (aiTab() === 'worky') {
          <div class="ai-panel">
            <div class="ai-panel-intro worky-intro">
              <mat-icon>smart_toy</mat-icon>
              <div>
                <strong>Worky</strong>
                <p>Revisa el diagrama actual con Claude y te propone correcciones que puede aplicar automÃ¡ticamente.</p>
              </div>
            </div>

            <button mat-flat-button color="primary" class="full-width"
                    [disabled]="workyLoading()"
                    (click)="loadWorkySuggestions()">
              @if (workyLoading()) {
                <mat-spinner diameter="18" style="display:inline-block;margin-right:6px"></mat-spinner> Revisando workflow...
              } @else {
                <mat-icon>psychology_alt</mat-icon> Revisar con Worky
              }
            </button>

            @if (workyAssistant()) {
              <div class="worky-summary-card">
                <div class="worky-summary-header">
                  <mat-icon>tips_and_updates</mat-icon>
                  <strong>{{ workyAssistant()!.assistantName }}</strong>
                </div>
                <p>{{ workyAssistant()!.summary }}</p>
              </div>

              @if (workyAssistant()!.suggestions.length > 0) {
                <div class="worky-list">
                  @for (suggestion of workyAssistant()!.suggestions; track suggestion.id) {
                    <div class="worky-card">
                      <div class="worky-card-header">
                        <strong>{{ suggestion.message }}</strong>
                        <span class="bn-badge" [ngClass]="workyBadgeClass(suggestion.priority)">{{ suggestion.priority }}</span>
                      </div>
                      <p class="worky-reason">{{ suggestion.reason }}</p>
                      @if (suggestion.actions.length > 0) {
                        <div class="ai-actions-preview">
                          @for (action of suggestion.actions; track $index) {
                            <div class="ai-action-row">
                              <mat-icon class="ai-action-icon">{{ aiActionIcon(action.type) }}</mat-icon>
                              <span>{{ aiActionLabel(action) }}</span>
                            </div>
                          }
                        </div>
                      } @else {
                        <div class="worky-no-actions">
                          <mat-icon>info</mat-icon>
                          <span>Esta sugerencia es consultiva. Todavia no tiene una accion automatica asociada.</span>
                        </div>
                      }
                      <button mat-stroked-button class="full-width"
                              [disabled]="workyLoading() || aiLoading() || !suggestion.actions.length"
                              (click)="applyWorkySuggestion(suggestion)">
                        <mat-icon>auto_fix_high</mat-icon> Aplicar sugerencia
                      </button>
                    </div>
                  }
                </div>
              }
            }
          </div>
        } @else if (aiTab() === 'analyze') {
          <div class="ai-panel">
            <div class="ai-panel-intro">
              <mat-icon>insights</mat-icon>
              <div>
                <strong>Análisis de cuellos de botella</strong>
                <p>Claude analiza el flujo, detecta cuellos de botella y propone optimizaciones.</p>
              </div>
            </div>

            <button mat-flat-button color="primary" class="full-width"
                    [disabled]="bottleneckLoading()"
                    (click)="analyzeBottlenecks()">
              @if (bottleneckLoading()) {
                <mat-spinner diameter="18" style="display:inline-block;margin-right:6px"></mat-spinner> Analizando...
              } @else {
                <mat-icon>psychology</mat-icon> Analizar workflow
              }
            </button>

            @if (bottleneckResult()) {
              <div class="bn-summary">
                <mat-icon>summarize</mat-icon>
                <div>
                  <p>{{ bottleneckResult().summary }}</p>
                  <div class="bn-workflow-metrics">
                    <span>Tiempo promedio del workflow: {{ bottleneckResult().workflowAverageHours ?? 0 }} h</span>
                    <span>Tiempo esperado del workflow: {{ bottleneckResult().workflowExpectedHours ?? 0 }} h</span>
                    <span>Tramites analizados: {{ bottleneckResult().sampleProcedures ?? 0 }}</span>
                  </div>
                </div>
              </div>

              @if (bottleneckResult().bottlenecks?.length > 0) {
                <div class="section-title">Cuellos de botella detectados</div>
                @for (bn of bottleneckResult().bottlenecks; track bn.stageId) {
                  <div class="bn-card" [class.bn-high]="bn.severity === 'high'"
                       [class.bn-medium]="bn.severity === 'medium'"
                       [class.bn-low]="bn.severity === 'low'">
                    <div class="bn-card-header">
                      <mat-icon>{{ bnIcon(bn.type) }}</mat-icon>
                      <strong>{{ bn.stageName }}</strong>
                      <span class="bn-badge bn-badge-{{ bn.severity }}">{{ bn.severity }}</span>
                    </div>
                    <div class="bn-metrics">
                      <span>Tiempo promedio: {{ bn.averageHours ?? 0 }} h</span>
                      <span>Entradas: {{ bn.indegree ?? 0 }}</span>
                      <span>Salidas: {{ bn.outdegree ?? 0 }}</span>
                    </div>
                    <p class="bn-desc">{{ bn.description }}</p>
                    <div class="bn-rec">
                      <mat-icon>lightbulb</mat-icon>
                      <span>{{ bn.recommendation }}</span>
                    </div>
                  </div>
                }
              }

              @if (bottleneckResult().parallelizationOpportunities?.length > 0) {
                <div class="section-title">Oportunidades de paralelización</div>
                @for (op of bottleneckResult().parallelizationOpportunities; track $index) {
                  <div class="bn-parallel-card">
                    <mat-icon>account_tree</mat-icon>
                    <p>{{ op.reason }}</p>
                  </div>
                }
              }
            }
          </div>
        } @else {

        <!-- TRANSITION inspector -->
        @if (selectedTransition()) {
          <div class="inspector-header">
            <div>
              <p class="eyebrow">Transición · flujo de datos</p>
              <h3>
                <span class="stage-pill">{{ getStageName(selectedTransition()!.fromStageId) }}</span>
                <mat-icon class="arrow-icon">arrow_forward</mat-icon>
                <span class="stage-pill">{{ getStageName(selectedTransition()!.toStageId) }}</span>
              </h3>
            </div>
            <button mat-icon-button color="warn" (click)="deleteSelectedTransition()"
                    matTooltip="Eliminar conexión">
              <mat-icon>delete</mat-icon>
            </button>
          </div>

          @if (isProcessNodeType(editForm.nodeType)) {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Etiqueta de la conexión</mat-label>
            <input matInput [(ngModel)]="transEditName" placeholder="ej: Aprobado, Rechazado">
          </mat-form-field>
          }

          <div class="section-title">¿Qué datos pasan por esta conexión?</div>
          <p class="field-help">
            Cuando un trámite avanza hacia
            <strong>{{ getStageName(selectedTransition()!.toStageId) }}</strong>,
            selecciona qué información se transfiere.
            @if (transitionSourceLabel(selectedTransition()!)) {
              <br><span style="color:#6366f1;font-size:11px">{{ transitionSourceLabel(selectedTransition()!) }}</span>
            }
          </p>

          <div class="radio-group">
            <label class="radio-opt" [class.active]="transEditMode === 'all'">
              <input type="radio" [(ngModel)]="transEditMode" value="all">
              <mat-icon>select_all</mat-icon> Todos los campos
            </label>
            <label class="radio-opt" [class.active]="transEditMode === 'selected'">
              <input type="radio" [(ngModel)]="transEditMode" value="selected">
              <mat-icon>checklist</mat-icon> Campos específicos
            </label>
            <label class="radio-opt" [class.active]="transEditMode === 'files-only'">
              <input type="radio" [(ngModel)]="transEditMode" value="files-only">
              <mat-icon>attach_file</mat-icon> Solo archivos
            </label>
            <label class="radio-opt" [class.active]="transEditMode === 'none'">
              <input type="radio" [(ngModel)]="transEditMode" value="none">
              <mat-icon>block</mat-icon> Ninguno
            </label>
          </div>

          @if (transEditMode === 'selected') {
            @if (sourceStageFields().length > 0) {
              <div class="field-check-list">
                <p class="subtle">Campos del formulario de "{{ getStageName(selectedTransition()!.fromStageId) }}":</p>
                @for (field of sourceStageFields(); track field.id) {
                  <label class="check-row">
                    <input type="checkbox"
                           [checked]="transEditFields.includes(field.name)"
                           (change)="toggleFieldForward(field.name, $any($event.target).checked)">
                    <div class="check-field-info">
                      <span class="check-field-label">{{ field.label }}</span>
                      <span class="check-field-name">{{ field.name }}</span>
                    </div>
                    <span class="field-type-tag">{{ field.type }}</span>
                  </label>
                }
              </div>
            } @else {
              <div class="no-fields-note">
                <mat-icon>info_outline</mat-icon>
                <p>La etapa origen no tiene formulario con campos. Guarda primero el formulario en la etapa "{{ getStageName(selectedTransition()!.fromStageId) }}".</p>
              </div>
            }
          }

          <div class="toggle-list" style="margin-top:12px">
            <mat-slide-toggle [(ngModel)]="transEditIncludeFiles">
              Incluir archivos adjuntos
            </mat-slide-toggle>
          </div>

          <div class="inspector-actions">
            <button mat-button (click)="clearSelection()">Cerrar</button>
            <button mat-flat-button color="primary" (click)="saveTransition()">
              <mat-icon>save</mat-icon> Guardar flujo
            </button>
          </div>

        <!-- STAGE inspector -->
        } @else if (selectedStage()) {
          <div class="inspector-header">
            <div>
              <p class="eyebrow">Inspector</p>
              <h3>{{ selectedStage()!.name }}</h3>
            </div>
            <button mat-icon-button color="warn" (click)="deleteStage(selectedStage()!)"
                    matTooltip="Eliminar etapa">
              <mat-icon>delete</mat-icon>
            </button>
          </div>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Nombre</mat-label>
            <input matInput [(ngModel)]="editForm.name">
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Descripción</mat-label>
            <mat-select [(ngModel)]="editForm.nodeType"
                        (ngModelChange)="onNodeTypeChange($event)">
              <mat-option value="start">â¬¤ Inicio (nodo inicial)</mat-option>
              <mat-option value="process">â–­ Proceso (actividad)</mat-option>
              <mat-option value="decision">â—‡ DecisiÃ³n (condicional)</mat-option>
              <mat-option value="fork">â” BifurcaciÃ³n (inicio paralelo)</mat-option>
              <mat-option value="join">â” UniÃ³n (fin paralelo)</mat-option>
              <mat-option value="loop">â†º IteraciÃ³n (loop)</mat-option>
              <mat-option value="end">â—Ž Fin (nodo final)</mat-option>
            </mat-select>
          </mat-form-field>

          @if (isProcessNodeType(editForm.nodeType)) {
          <div class="two-cols">
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Tipo de nodo</mat-label>
              <mat-select [(ngModel)]="editForm.nodeType"
                          (ngModelChange)="onNodeTypeChange($event)">
                <mat-option value="start">⬤ Inicio (nodo inicial)</mat-option>
                <mat-option value="process">▭ Proceso (actividad)</mat-option>
                <mat-option value="decision">◇ Decisión (condicional)</mat-option>
                <mat-option value="fork">━ Bifurcación (inicio paralelo)</mat-option>
                <mat-option value="join">━ Unión (fin paralelo)</mat-option>
                <mat-option value="loop">↺ Iteración (loop)</mat-option>
                <mat-option value="end">◎ Fin (nodo final)</mat-option>
              </mat-select>
            </mat-form-field>

            @if (isProcessNodeType(editForm.nodeType)) {
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Departamento responsable</mat-label>
              <mat-select [(ngModel)]="editForm.responsibleDepartmentId"
                          (ngModelChange)="onDepartmentChange($event)">
                @for (department of availableDepartments(); track department.id) {
                  <mat-option [value]="department.id">{{ department.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            }
          </div>

          @if (isProcessNodeType(editForm.nodeType)) {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Rol responsable</mat-label>
            <mat-select [(ngModel)]="editForm.responsibleJobRoleId"
                        [disabled]="!editForm.responsibleDepartmentId">
              <mat-option value="">— Sin rol específico —</mat-option>
              @for (role of jobRoles(); track role.id) {
                <mat-option [value]="role.id">{{ role.name }}</mat-option>
              }
              @if (jobRoles().length === 0 && editForm.responsibleDepartmentId) {
                <mat-option disabled value="">Sin roles en este departamento</mat-option>
              }
            </mat-select>
          </mat-form-field>
          }

          <div class="two-cols">
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Tipo de flujo</mat-label>
              <mat-select [(ngModel)]="editForm.flowType">
                <mat-option value="SECUENCIAL">SECUENCIAL</mat-option>
                <mat-option value="ALTERNATIVO">ALTERNATIVO</mat-option>
                <mat-option value="ITERATIVO">ITERATIVO</mat-option>
                <mat-option value="PARALELO">PARALELO</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Hrs que toma la actividad</mat-label>
              <input matInput type="number" [(ngModel)]="editForm.slaHours">
            </mat-form-field>
          </div>

          <div class="toggle-list">
            <mat-slide-toggle [(ngModel)]="editForm.requiresApproval">Requiere aprobación</mat-slide-toggle>
            <mat-slide-toggle [(ngModel)]="editForm.requiresForm">Requiere formulario</mat-slide-toggle>
            <mat-slide-toggle [(ngModel)]="editForm.requiresFile">Requiere archivo</mat-slide-toggle>
          </div>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>DescripciÃ³n</mat-label>
            <textarea matInput rows="2" [(ngModel)]="editForm.description"></textarea>
          </mat-form-field>
          }

          @if (editForm.nodeType === 'loop') {
            <div class="two-cols" style="margin-top:10px">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Etiqueta Repetir</mat-label>
                <input matInput [(ngModel)]="editForm.trueLabel" placeholder="Repetir">
              </mat-form-field>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Etiqueta Salir</mat-label>
                <input matInput [(ngModel)]="editForm.falseLabel" placeholder="Salir">
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Condición de iteración</mat-label>
              <input matInput [(ngModel)]="editForm.condition" placeholder="ej: intentos < 3">
            </mat-form-field>
          } @else if (editForm.nodeType === 'decision') {
            <div class="two-cols" style="margin-top:10px">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Etiqueta Sí</mat-label>
                <input matInput [(ngModel)]="editForm.trueLabel">
              </mat-form-field>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Etiqueta No</mat-label>
                <input matInput [(ngModel)]="editForm.falseLabel">
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Expresión de condición</mat-label>
              <input matInput [(ngModel)]="editForm.condition" placeholder="ej: aprobado === true">
            </mat-form-field>
          }

          <!-- ── Incoming data from other stages ──────────────── -->
          @if (incomingDataForSelected().length > 0) {
            <div class="section-title">
              <mat-icon style="font-size:14px;vertical-align:middle;margin-right:4px">input</mat-icon>
              Datos que recibe esta etapa
            </div>
            @for (inc of incomingDataForSelected(); track inc.transitionId) {
              <div class="incoming-card">
                <div class="incoming-header">
                  <span class="from-pill">{{ inc.fromStageName }}</span>
                  <mat-icon class="inc-arrow">arrow_right_alt</mat-icon>
                  <span class="to-pill">Esta etapa</span>
                  @if (inc.transitionName) {
                    <span class="inc-via">vía "{{ inc.transitionName }}"</span>
                  }
                </div>

                @if (inc.mode === 'files-only') {
                  <div class="inc-files-only">
                    <mat-icon>attach_file</mat-icon> Solo archivos adjuntos
                  </div>
                } @else if (inc.fields.length === 0 && !inc.includeFiles) {
                  <div class="inc-empty">Sin campos configurados aún · haz clic en la flecha para configurar</div>
                } @else {
                  <div class="inc-fields">
                    @for (f of inc.fields; track f.name) {
                      <div class="inc-field-row">
                        <mat-icon class="inc-field-icon">{{ fieldTypeIcon(f.type) }}</mat-icon>
                        <span class="inc-field-label">{{ f.label }}</span>
                        <span class="inc-field-type">{{ f.type }}</span>
                      </div>
                    }
                    @if (inc.includeFiles) {
                      <div class="inc-field-row inc-files-row">
                        <mat-icon class="inc-field-icon">attach_file</mat-icon>
                        <span class="inc-field-label">Archivos adjuntos</span>
                      </div>
                    }
                    @if (inc.mode === 'all' && inc.fields.length > 0) {
                      <div class="inc-all-note">Todos los campos del formulario</div>
                    }
                  </div>
                }
              </div>
            }
          }

          <!-- Outgoing transitions list -->
          <div class="section-title">Conexiones salientes</div>
          <div class="transition-list">
            @for (t of transitionsFromSelected(); track t.id) {
              <div class="transition-row" [class.t-selected]="selectedTransition()?.id === t.id">
                <mat-icon class="t-icon">arrow_right_alt</mat-icon>
                <div class="t-info">
                  <strong>{{ getStageName(t.toStageId) }}</strong>
                  @if (t.name) { <span class="t-label">{{ t.name }}</span> }
                  @if (t.forwardConfig?.mode === 'selected' && t.forwardConfig!.fieldNames.length) {
                    <span class="t-fields">{{ t.forwardConfig!.fieldNames.length }} campos</span>
                  }
                  @if (t.forwardConfig?.mode === 'all') {
                    <span class="t-fields">todos los campos</span>
                  }
                </div>
                <div class="t-actions">
                  <button mat-icon-button (click)="selectTransitionById(t.id)"
                          matTooltip="Configurar flujo de datos">
                    <mat-icon>tune</mat-icon>
                  </button>
                  <button mat-icon-button color="warn" (click)="deleteTransition(t.id)">
                    <mat-icon>close</mat-icon>
                  </button>
                </div>
              </div>
            }
            @empty {
              <div class="subtle-empty">
                Sin conexiones · usa <mat-icon style="font-size:14px;vertical-align:middle">add_link</mat-icon>
                sobre la etapa para conectar
              </div>
            }
          </div>

          <!-- Form builder -->
          @if (isProcessNodeType(editForm.nodeType) && editForm.requiresForm) {
            <div class="section-title">Formulario de etapa</div>
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Título formulario</mat-label>
              <input matInput [(ngModel)]="editForm.formTitle">
            </mat-form-field>

            <div class="field-list">
              @for (field of editForm.formFields; track field.id; let i = $index) {
                <div class="field-card">
                  <div class="two-cols">
                    <mat-form-field appearance="outline" class="full-width">
                      <mat-label>Etiqueta</mat-label>
                      <input matInput [(ngModel)]="field.label">
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="full-width">
                      <mat-label>Tipo</mat-label>
                      <mat-select [(ngModel)]="field.type">
                        @for (ft of fieldTypes; track ft) {
                          <mat-option [value]="ft">{{ ft }}</mat-option>
                        }
                      </mat-select>
                    </mat-form-field>
                  </div>
                  <div class="two-cols">
                    <mat-form-field appearance="outline" class="full-width">
                      <mat-label>Nombre interno</mat-label>
                      <input matInput [(ngModel)]="field.name">
                    </mat-form-field>
                    <mat-form-field appearance="outline" class="full-width">
                      <mat-label>Placeholder</mat-label>
                      <input matInput [(ngModel)]="field.placeholder">
                    </mat-form-field>
                  </div>
                  <div class="field-bottom-row">
                    <mat-slide-toggle [(ngModel)]="field.isRequired">Obligatorio</mat-slide-toggle>
                    <div class="field-order-btns">
                      <button mat-icon-button (click)="moveField(i, -1)" [disabled]="i === 0"><mat-icon>arrow_upward</mat-icon></button>
                      <button mat-icon-button (click)="moveField(i, 1)" [disabled]="i === editForm.formFields.length - 1"><mat-icon>arrow_downward</mat-icon></button>
                      <button mat-icon-button color="warn" (click)="removeField(i)"><mat-icon>delete_outline</mat-icon></button>
                    </div>
                  </div>
                </div>
              }
            </div>
            <button mat-stroked-button class="full-width" (click)="addField()" style="margin-top:6px">
              <mat-icon>add</mat-icon> Agregar campo
            </button>
          }

          <div class="inspector-actions">
            <button mat-button (click)="clearSelection()">Cerrar</button>
            <button mat-flat-button color="primary" (click)="saveStage()">
              <mat-icon>save</mat-icon> Guardar
            </button>
          </div>

        <!-- EMPTY state -->
        } @else {
          <div class="empty-inspector">
            <mat-icon>account_tree</mat-icon>
            <h3>Editor de flujo</h3>
            <div class="empty-tips">
              <div class="tip">
                <mat-icon>ads_click</mat-icon>
                <span>Clic en una <strong>etapa</strong> para editar sus propiedades y formulario</span>
              </div>
              <div class="tip">
                <mat-icon>add_link</mat-icon>
                <span>Clic en <strong>el botón de conexión</strong> de una etapa, luego clic en la etapa destino</span>
              </div>
              <div class="tip">
                <mat-icon>timeline</mat-icon>
                <span>Clic en una <strong>flecha</strong> para configurar qué datos del formulario pasan por esa conexión</span>
              </div>
            </div>
          </div>
        }
        } <!-- end @else inspector -->
      </aside>
    </div>
  }
</div>
  `,
  styles: [`
    /* ── Page shell ─────────────────────────────────────────── */
    .editor-page { min-height: 100%; background: #eef2ff; }

    .editor-header {
      display: flex; align-items: center; gap: 16px;
      padding: 18px 24px; background: #1e293b; color: #fff;
    }
    .header-copy h2 { margin: 2px 0; font-size: 21px; font-weight: 700; }
    .header-copy span { color: rgba(255,255,255,.6); font-size: 12px; }
    .eyebrow { margin: 0; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: #94a3b8; }
    .header-actions { margin-left: auto; display: flex; gap: 10px; align-items: center; }

    .connect-hint {
      display: flex; align-items: center; gap: 8px;
      background: rgba(79,70,229,.25); border: 1px solid rgba(99,102,241,.5);
      border-radius: 12px; padding: 8px 14px;
      font-size: 13px; font-weight: 600; color: #c7d2fe;
      animation: pulse-bg 1.4s ease-in-out infinite;
    }
    .connect-hint mat-icon { font-size: 18px; }

    @keyframes pulse-bg {
      0%, 100% { background: rgba(79,70,229,.25); }
      50%       { background: rgba(79,70,229,.4); }
    }

    .loading-center { display: flex; justify-content: center; padding: 80px; }

    /* ── Layout ─────────────────────────────────────────────── */
    .editor-layout {
      display: grid;
      grid-template-columns: minmax(0,1fr) 390px;
      gap: 14px; padding: 14px;
      height: calc(100vh - 80px);
      box-sizing: border-box;
    }

    /* ── Board card ─────────────────────────────────────────── */
    .board-card {
      background: #fff; border-radius: 20px;
      border: 1px solid #e2e8f0;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .board-toolbar {
      display: flex; justify-content: space-between; align-items: flex-start;
      padding: 14px 18px 12px; border-bottom: 1px solid #f1f5f9; flex-shrink: 0;
    }
    .board-toolbar h3 { font-size: 15px; font-weight: 700; color: #0f172a; margin: 0 0 2px; }
    .board-toolbar p { color: #64748b; font-size: 12px; margin: 0; }

    .legend { display: flex; gap: 8px; align-items: center; flex-shrink: 0; }
    .leg-item {
      font-size: 10px; font-weight: 600;
      display: flex; align-items: center; gap: 4px;
      padding: 2px 8px; border-radius: 99px; border: 1px solid;
    }
    .leg-item::before { content:''; width:7px; height:7px; border-radius:50%; background:currentColor; }
    .start-dot    { color: #16a34a; }
    .process-dot  { color: #2563eb; }
    .decision-dot { color: #d97706; }
    .end-dot      { color: #dc2626; }
    .fork-dot     { color: #1e293b; }
    .loop-dot     { color: #f97316; }
    .iterative-dot { color: #7c3aed; }
    /* fork-dot y iterative-dot usan una línea en vez de círculo */
    .fork-dot::before     { border-radius: 2px !important; width: 14px !important; height: 4px !important; background: #1e293b !important; }
    .iterative-dot::before { background: #7c3aed !important; }

    /* ── Board wrap ─────────────────────────────────────────── */
    .board-wrap {
      position: relative; flex: 1; overflow: auto; padding: 16px;
    }
    /* cursor changes when in connection mode */
    .connecting-mode .board-wrap { cursor: crosshair; }

    .connections-svg {
      position: absolute; top: 0; left: 0; z-index: 2;
    }

    /* ── Free canvas (swimlane layout) ─────────────────────── */
    .free-canvas {
      position: relative;
    }

    /* Each stage node is absolutely positioned over the lane bg */
    .stage-node.free-node {
      position: absolute;
      width: 210px;
      z-index: 3;
      box-sizing: border-box;
    }

    /* Circle and diamond nodes don't need fixed width */
    .node-circle.free-node,
    .node-diamond-wrap.free-node {
      width: auto;
      min-width: 90px;
    }

    .free-node.is-dragging {
      cursor: grabbing;
      opacity: .85;
      box-shadow: 0 8px 28px rgba(0,0,0,.18);
      z-index: 10;
    }

    /* ── Lane stripe (vertical column background) ───────────── */
    .lane-stripe {
      position: absolute;
      top: 0;
      height: 100%;
      border-radius: 16px;
      background: color-mix(in srgb, var(--lane-color, #818cf8) 5%, white);
      border: 1.5px solid color-mix(in srgb, var(--lane-color, #818cf8) 22%, transparent);
      z-index: 1;
      box-sizing: border-box;
      overflow: hidden;
    }

    .lane-stripe-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 12px 8px;
      border-bottom: 1.5px solid color-mix(in srgb, var(--lane-color, #818cf8) 22%, transparent);
      background: color-mix(in srgb, var(--lane-color, #818cf8) 12%, white);
      font-size: 10px; font-weight: 700; letter-spacing: .07em;
      text-transform: uppercase; color: var(--lane-color, #4338ca);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }

    .lane-stripe-header span {
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;
    }

    .lane-stripe-header strong {
      flex-shrink: 0; margin-left: 6px;
      min-width: 20px; height: 20px;
      display: grid; place-items: center;
      border-radius: 50%; background: #fff;
      color: var(--lane-color, #4338ca); font-size: 10px;
      border: 1.5px solid color-mix(in srgb, var(--lane-color, #818cf8) 30%, transparent);
    }

    /* ── Stage node ─────────────────────────────────────────── */
    .stage-node {
      background: #fff; border: 1.5px solid #e2e8f0;
      border-radius: 16px; padding: 12px 14px;
      cursor: pointer; transition: box-shadow .15s, border-color .15s, transform .1s;
      position: relative;
    }
    .stage-node:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(0,0,0,.06); }
    .stage-node.selected { border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79,70,229,.13); }
    .stage-node.locked-by-other {
      opacity: .68; cursor: not-allowed; box-shadow: inset 0 0 0 2px rgba(239,68,68,.18);
    }
    .stage-node.locked-by-other:hover { transform: none; box-shadow: inset 0 0 0 2px rgba(239,68,68,.18); }

    /* Highlight potential targets when connecting */
    .stage-node.connecting-target {
      border-color: #4f46e5; border-style: dashed;
      box-shadow: 0 0 0 3px rgba(79,70,229,.1);
      cursor: crosshair;
    }
    .stage-node.connecting-source {
      border-color: #4f46e5; border-style: solid;
      box-shadow: 0 0 0 4px rgba(79,70,229,.2);
      opacity: .8;
    }

    /* Process node left border accent */
    .stage-node.nt-process { border-left: 4px solid #2563eb; }

    .node-top-row { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
    .node-order   { font-size: 10px; font-weight: 700; color: #94a3b8; }

    .node-icon-wrap {
      width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center;
    }
    .node-icon-wrap mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .icon-process  { background: #dbeafe; color: #2563eb; }

    .node-type-badge { font-size: 9px; font-weight: 700; letter-spacing: .06em; color: #94a3b8; }

    /* ── START / END circle nodes ───────────────────────────── */
    .node-circle {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      padding: 8px 4px !important;
      display: flex; flex-direction: column;
      align-items: center; gap: 8px;
      position: relative;
    }
    .node-circle.selected .circle-body { outline: 3px solid #4f46e5; outline-offset: 4px; }
    .node-circle.connecting-target .circle-body { outline: 2px dashed #4f46e5; outline-offset: 4px; }

    .circle-body {
      width: 70px; height: 70px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
    }
    /* START: solid black disc (UML 2.5 nodo inicial) */
    .start-body {
      background: #1e293b;
      box-shadow: 0 3px 12px rgba(30,41,59,.35);
    }
    .start-body .circle-inner { display: none; }

    /* END: black ring with filled disc inside (UML 2.5 nodo final) */
    .end-body {
      background: transparent;
      border: 4px solid #1e293b;
      box-shadow: 0 3px 12px rgba(30,41,59,.25);
    }
    .end-inner {
      width: 44px; height: 44px; border-radius: 50%;
      background: #1e293b;
    }

    .circle-label {
      font-size: 11px; font-weight: 700; color: #0f172a;
      text-align: center; max-width: 100px;
      word-break: break-word; line-height: 1.3;
    }

    /* ── DECISION diamond node ──────────────────────────────── */
    .node-diamond-wrap {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      padding: 8px 4px !important;
      display: flex; flex-direction: column;
      align-items: center; gap: 8px;
      position: relative;
    }
    .node-diamond-wrap.selected .diamond-shape { outline: 3px solid #4f46e5; outline-offset: 6px; }
    .node-diamond-wrap.connecting-target .diamond-shape { outline: 2px dashed #4f46e5; outline-offset: 6px; }

    .diamond-shape {
      width: 90px; height: 90px;
      background: #fef3c7;
      border: 2.5px solid #d97706;
      transform: rotate(45deg);
      border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 3px 12px rgba(217,119,6,.2);
    }
    .diamond-content {
      transform: rotate(-45deg);
      text-align: center;
      padding: 4px;
      width: 72px;
    }
    .diamond-name {
      font-size: 11px; font-weight: 700; color: #78350f;
      display: block; word-break: break-word; line-height: 1.25;
    }

    /* Sí / No branch labels */
    .decision-branches {
      display: flex; justify-content: space-between;
      width: 110px; margin-top: -2px;
    }
    .branch-label {
      display: flex; align-items: center; gap: 2px;
      font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 99px;
    }
    .branch-label mat-icon { font-size: 12px; width: 12px; height: 12px; }
    .branch-yes { background: #dcfce7; color: #15803d; }
    .branch-no  { background: #fee2e2; color: #dc2626; }

    /* Branch connect buttons (decision node) */
    .branch-connect {
      display: flex; align-items: center; gap: 3px;
      font-size: 10px; font-weight: 700; padding: 4px 8px; border-radius: 99px;
      border: 1.5px dashed; cursor: pointer; transition: all .15s;
    }
    .branch-connect mat-icon { font-size: 12px; width: 12px; height: 12px; }
    .branch-connect-yes {
      background: #f0fdf4; color: #15803d; border-color: #86efac;
    }
    .branch-connect-yes:hover {
      background: #dcfce7; border-style: solid; transform: scale(1.05);
    }
    .branch-connect-no {
      background: #fff1f2; color: #dc2626; border-color: #fca5a5;
    }
    .branch-connect-no:hover {
      background: #fee2e2; border-style: solid; transform: scale(1.05);
    }

    .diamond-flags {
      display: flex; gap: 5px; align-items: center; justify-content: center; flex-wrap: wrap;
    }

    /* ── BIFURCACIÓN / UNIÓN (barra gruesa negra UML 2.5) ────── */
    .stage-node.node-fork-wrap,
    .stage-node.node-fork-wrap.free-node {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      padding: 4px 0 !important;
      width: auto !important;
      min-width: 0 !important;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      cursor: pointer;
    }
    .stage-node.node-fork-wrap:hover {
      transform: none !important;
      box-shadow: none !important;
    }
    .stage-node.node-fork-wrap.selected .fork-bar    { outline: 3px solid #4f46e5; outline-offset: 3px; }
    .stage-node.node-fork-wrap.connecting-target .fork-bar { outline: 2px dashed #4f46e5; outline-offset: 3px; }
    .stage-node.node-fork-wrap.connecting-source .fork-bar { outline: 3px solid #4f46e5; outline-offset: 3px; }
    .stage-node.node-fork-wrap:hover .connect-handle { opacity: 1; }

    .fork-bar {
      width: 150px;
      height: 10px;
      background: #1e293b;
      border-radius: 2px;
      flex-shrink: 0;
    }
    .fork-type-label {
      font-size: 10px; font-weight: 700; color: #1e293b;
    }
    .fork-name {
      font-size: 11px; font-weight: 500; color: #475569;
      text-align: center; max-width: 155px;
      word-break: break-word; line-height: 1.3;
    }

    /* Connect handle: hidden by default, shown on hover */
    .connect-handle {
      margin-left: auto;
      width: 24px; height: 24px; border-radius: 8px;
      border: none; background: transparent; cursor: pointer;
      display: grid; place-items: center; color: #94a3b8;
      opacity: 0; transition: opacity .15s, background .15s, color .15s;
      padding: 0;
    }
    .connect-handle mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .stage-node:hover .connect-handle { opacity: 1; }
    .connect-handle:hover { background: #eef2ff; color: #4f46e5; }

    .node-title { display: block; font-size: 14px; font-weight: 600; color: #0f172a; margin-bottom: 3px; }
    .node-desc  { font-size: 11px; color: #94a3b8; margin: 0 0 8px; }

    .node-flags { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .flag {
      width: 22px; height: 22px; border-radius: 6px;
      display: grid; place-items: center; background: #f1f5f9; color: #64748b;
    }
    .flag mat-icon { font-size: 13px; width: 13px; height: 13px; }
    .flag-cond { background: #fef3c7; color: #d97706; }
    .sla-pill {
      margin-left: auto; font-size: 10px; font-weight: 600;
      color: #4f46e5; background: #eef2ff; padding: 2px 8px; border-radius: 99px;
    }

    /* ── Inspector ──────────────────────────────────────────── */
    .inspector-card {
      background: #fff; border-radius: 20px; border: 1px solid #e2e8f0;
      padding: 18px; overflow-y: auto; height: 100%; box-sizing: border-box;
    }

    .inspector-header {
      display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;
    }
    .inspector-header h3 {
      font-size: 14px; font-weight: 700; color: #0f172a; margin: 2px 0 0;
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    }
    .stage-pill {
      background: #eef2ff; color: #4f46e5;
      padding: 2px 10px; border-radius: 99px; font-size: 13px;
    }
    .arrow-icon { font-size: 16px; color: #94a3b8; }

    .field-help { font-size: 12px; color: #64748b; margin: 0 0 12px; line-height: 1.5; }

    .full-width  { width: 100%; }
    .two-cols    { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .toggle-list { display: flex; flex-direction: column; gap: 12px; }

    .section-title {
      margin: 16px 0 8px; font-size: 11px; font-weight: 700;
      letter-spacing: .08em; text-transform: uppercase; color: #64748b;
    }

    /* Transition list inside stage inspector */
    .transition-list { display: flex; flex-direction: column; gap: 6px; }
    .transition-row {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 10px; border-radius: 12px;
      border: 1px solid #e2e8f0; background: #f8fafc;
    }
    .transition-row.t-selected { border-color: #4f46e5; background: #eef2ff; }
    .t-icon  { font-size: 18px; color: #94a3b8; flex-shrink: 0; }
    .t-info  { flex: 1; min-width: 0; }
    .t-info strong { font-size: 13px; color: #0f172a; }
    .t-label, .t-fields { display: block; font-size: 11px; color: #64748b; }
    .t-fields { color: #4f46e5; font-weight: 600; }
    .t-actions { display: flex; gap: 2px; }

    .subtle-empty {
      text-align: center; padding: 14px; color: #94a3b8; font-size: 12px;
      border: 1px dashed #e2e8f0; border-radius: 12px; line-height: 1.8;
      display: flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap;
    }

    /* Transition forward config */
    .radio-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
    .radio-opt {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; border-radius: 10px; border: 1px solid #e2e8f0;
      cursor: pointer; font-size: 13px; color: #334155; transition: all .13s;
    }
    .radio-opt input { display: none; }
    .radio-opt mat-icon { font-size: 16px; }
    .radio-opt.active { border-color: #4f46e5; background: #eef2ff; color: #4f46e5; font-weight: 600; }

    .field-check-list { display: flex; flex-direction: column; gap: 5px; }
    .check-row {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 10px; border-radius: 8px; border: 1px solid #f1f5f9;
      font-size: 13px; cursor: pointer; transition: background .12s;
    }
    .check-row:hover { background: #f8fafc; }
    .check-row input { accent-color: #4f46e5; width: 15px; height: 15px; flex-shrink: 0; }
    .check-field-info { flex: 1; min-width: 0; }
    .check-field-label { font-size: 13px; color: #0f172a; display: block; }
    .check-field-name  { font-size: 10px; color: #94a3b8; display: block; }
    .field-type-tag {
      font-size: 10px; background: #f1f5f9; color: #64748b;
      padding: 2px 6px; border-radius: 6px; white-space: nowrap;
    }
    .subtle { font-size: 12px; color: #64748b; margin: 0 0 8px; }

    .no-fields-note {
      display: flex; gap: 8px; padding: 12px;
      background: #fef3c7; border-radius: 10px; margin-bottom: 8px;
    }
    .no-fields-note mat-icon { color: #d97706; flex-shrink: 0; }
    .no-fields-note p { font-size: 12px; color: #78350f; margin: 0; line-height: 1.4; }

    /* ── Incoming data cards ────────────────────────────────── */
    .incoming-card {
      border: 1.5px solid #c7d2fe; border-radius: 14px;
      background: linear-gradient(135deg, #eef2ff 0%, #f0f9ff 100%);
      padding: 10px 12px; margin-bottom: 8px;
    }
    .incoming-header {
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 8px;
    }
    .from-pill {
      background: #4f46e5; color: #fff;
      font-size: 11px; font-weight: 700; padding: 2px 10px; border-radius: 99px;
    }
    .to-pill {
      background: #0891b2; color: #fff;
      font-size: 11px; font-weight: 700; padding: 2px 10px; border-radius: 99px;
    }
    .inc-arrow { font-size: 16px; color: #64748b; }
    .inc-via   { font-size: 11px; color: #64748b; font-style: italic; }

    .inc-fields { display: flex; flex-direction: column; gap: 4px; }
    .inc-field-row {
      display: flex; align-items: center; gap: 8px;
      padding: 5px 8px; border-radius: 8px; background: rgba(255,255,255,.75);
      border: 1px solid #e0e7ff;
    }
    .inc-field-icon { font-size: 14px; width: 14px; height: 14px; color: #4f46e5; }
    .inc-field-label { flex: 1; font-size: 12px; font-weight: 600; color: #1e293b; }
    .inc-field-type  { font-size: 10px; color: #64748b; background: #e0e7ff; padding: 1px 6px; border-radius: 6px; }
    .inc-files-row { border-color: #bae6fd; background: #f0f9ff; }
    .inc-files-row .inc-field-icon { color: #0891b2; }
    .inc-files-only {
      display: flex; align-items: center; gap: 6px;
      font-size: 12px; color: #0891b2; font-weight: 600;
    }
    .inc-empty { font-size: 11px; color: #94a3b8; font-style: italic; }
    .inc-all-note {
      font-size: 10px; color: #6366f1; font-weight: 600;
      text-align: right; margin-top: 2px;
    }

    /* Form field builder */
    .field-list { display: flex; flex-direction: column; gap: 10px; }
    .field-card { border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px; background: #f8fafc; }
    .field-bottom-row { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
    .field-order-btns { display: flex; gap: 2px; }

    .inspector-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

    /* Empty state */
    .empty-inspector {
      min-height: 65%; display: flex; flex-direction: column;
      align-items: center; justify-content: center; padding: 16px; text-align: center;
    }
    .empty-inspector > mat-icon { font-size: 44px; width: 44px; height: 44px; color: #818cf8; }
    .empty-inspector h3 { font-size: 17px; color: #0f172a; margin: 10px 0 16px; }
    .empty-tips { display: flex; flex-direction: column; gap: 10px; text-align: left; width: 100%; }
    .tip {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 10px 12px; background: #f8fafc; border-radius: 12px;
      border: 1px solid #f1f5f9;
    }
    .tip mat-icon { font-size: 18px; color: #818cf8; flex-shrink: 0; margin-top: 1px; }
    .tip span { font-size: 12px; color: #475569; line-height: 1.45; }

    /* ── CDK Drag-Drop ──────────────────────────────────────── */
    [cdkDrag] { cursor: grab; }
    [cdkDrag]:active { cursor: grabbing; }

    /* Ghost placeholder while dragging */
    .cdk-drag-placeholder {
      opacity: 0.35;
      border: 2px dashed #818cf8 !important;
      background: #eef2ff !important;
      border-radius: 16px;
      min-height: 60px;
    }
    /* The floating preview while dragging */
    .cdk-drag-preview {
      box-shadow: 0 8px 32px rgba(79,70,229,.25);
      border-radius: 16px;
      opacity: 0.92;
    }
    /* Smooth animation when items shift */
    .cdk-drop-list-dragging .stage-node:not(.cdk-drag-placeholder) {
      transition: transform 220ms cubic-bezier(.2,0,0,1);
    }
    /* Highlight the lane being dragged into */
    .cdk-drop-list-receiving .lane-body {
      background: rgba(99,102,241,.06);
    }

    /* ── Panel tabs (Inspector / IA) ───────────────────────── */
    .panel-tabs {
      display: flex; gap: 4px; margin-bottom: 14px; flex-wrap: wrap;
      background: #f1f5f9; border-radius: 12px; padding: 4px;
    }
    .panel-tab {
      flex: 1 1 120px; display: flex; align-items: center; justify-content: center; gap: 4px;
      padding: 6px 4px; border: none; border-radius: 9px; background: transparent;
      font-size: 11px; font-weight: 600; color: #64748b; cursor: pointer;
      transition: all .15s;
    }
    .panel-tab mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .panel-tab.active { background: #fff; color: #4f46e5; box-shadow: 0 1px 4px rgba(0,0,0,.08); }

    /* ── AI Panel ───────────────────────────────────────────── */
    .ai-panel { display: flex; flex-direction: column; gap: 12px; }

    .ai-panel-intro {
      display: flex; gap: 10px; align-items: flex-start;
      padding: 12px; background: linear-gradient(135deg,#eef2ff,#f0f9ff);
      border-radius: 12px; border: 1px solid #c7d2fe;
    }
    .ai-panel-intro mat-icon { color: #4f46e5; flex-shrink: 0; margin-top: 2px; }
    .ai-panel-intro strong { font-size: 13px; color: #1e293b; display: block; margin-bottom: 2px; }
    .ai-panel-intro p { font-size: 11px; color: #64748b; margin: 0; line-height: 1.4; }
    .worky-intro { background: linear-gradient(135deg,#ecfeff,#eef2ff); border-color: #a5f3fc; }

    .ai-examples { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .ai-ex-label { font-size: 10px; color: #94a3b8; font-weight: 600; }
    .ai-ex-chip {
      font-size: 10px; padding: 3px 8px; border-radius: 99px;
      border: 1px solid #c7d2fe; background: #eef2ff; color: #4f46e5;
      cursor: pointer; transition: all .13s;
    }
    .ai-ex-chip:hover { background: #4f46e5; color: #fff; }

    .ai-brief-card {
      display: flex; flex-direction: column; gap: 8px;
      padding: 12px; border-radius: 12px;
      border: 1px solid #dbeafe; background: linear-gradient(180deg,#f8fbff,#eef6ff);
    }
    .ai-brief-header {
      display: flex; align-items: center; gap: 6px;
      color: #1e3a8a;
    }
    .ai-brief-header mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .ai-brief-card p { margin: 0; font-size: 11px; line-height: 1.5; color: #475569; }

    .ai-response-card {
      border: 1.5px solid #a5b4fc; border-radius: 14px;
      background: linear-gradient(135deg,#eef2ff,#faf5ff); padding: 12px;
    }
    .ai-response-header {
      display: flex; align-items: center; gap: 6px; margin-bottom: 8px;
    }
    .ai-response-header mat-icon { color: #7c3aed; }
    .ai-response-header strong { font-size: 13px; color: #1e293b; }
    .ai-interpretation { font-size: 12px; color: #334155; margin: 0 0 6px; line-height: 1.5; }
    .ai-changes { font-size: 11px; color: #6366f1; font-weight: 600; margin: 0 0 8px; }

    .ai-actions-preview { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
    .ai-action-row {
      display: flex; align-items: center; gap: 6px;
      font-size: 11px; color: #334155;
      padding: 4px 8px; background: rgba(255,255,255,.7); border-radius: 8px;
    }
    .ai-action-icon { font-size: 14px; width: 14px; height: 14px; color: #4f46e5; }

    .ai-response-btns { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; }

    .ai-history { display: flex; flex-direction: column; gap: 4px; }
    .ai-history-header {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 10px; font-weight: 700; color: #94a3b8;
      text-transform: uppercase; letter-spacing: .08em; margin-bottom: 2px;
    }
    .ai-hist-msg {
      display: flex; gap: 6px; align-items: flex-start;
      padding: 5px 8px; border-radius: 8px; font-size: 11px; color: #475569;
    }
    .ai-hist-msg mat-icon { font-size: 13px; width: 13px; height: 13px; flex-shrink: 0; margin-top: 1px; }
    .ai-hist-user { background: #f1f5f9; }
    .ai-hist-ai   { background: #eef2ff; color: #4f46e5; }

    /* ── Bottleneck cards ───────────────────────────────────── */
    .worky-summary-card,
    .worky-card {
      border-radius: 12px;
      border: 1px solid #dbeafe;
      background: linear-gradient(180deg,#f8fbff,#f8fafc);
      padding: 12px;
    }
    .worky-summary-header,
    .worky-card-header {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      justify-content: space-between;
    }
    .worky-summary-header mat-icon { color: #0891b2; }
    .worky-summary-card p,
    .worky-reason {
      margin: 8px 0 0;
      font-size: 11px;
      color: #475569;
      line-height: 1.5;
    }
    .worky-list { display: flex; flex-direction: column; gap: 10px; }
    .worky-card-header strong {
      font-size: 12px;
      color: #0f172a;
      line-height: 1.4;
      flex: 1;
    }
    .worky-no-actions {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      font-size: 11px;
      color: #475569;
      background: #f8fafc;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .worky-no-actions mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
      color: #0891b2;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .bn-summary {
      display: flex; gap: 8px; padding: 12px;
      background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;
    }
    .bn-summary mat-icon { color: #0891b2; flex-shrink: 0; }
    .bn-summary p { font-size: 12px; color: #334155; margin: 0; line-height: 1.5; }
    .bn-workflow-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .bn-workflow-metrics span {
      font-size: 10px;
      font-weight: 700;
      color: #0f172a;
      background: #e0f2fe;
      border: 1px solid #bae6fd;
      border-radius: 999px;
      padding: 4px 8px;
    }

    .bn-card {
      border-radius: 12px; padding: 10px 12px; border: 1.5px solid;
    }
    .bn-high   { border-color: #fca5a5; background: #fff1f2; }
    .bn-medium { border-color: #fcd34d; background: #fffbeb; }
    .bn-low    { border-color: #86efac; background: #f0fdf4; }

    .bn-card-header {
      display: flex; align-items: center; gap: 6px; margin-bottom: 5px;
    }
    .bn-card-header mat-icon { font-size: 16px; }
    .bn-high   .bn-card-header mat-icon { color: #dc2626; }
    .bn-medium .bn-card-header mat-icon { color: #d97706; }
    .bn-low    .bn-card-header mat-icon { color: #16a34a; }
    .bn-card-header strong { font-size: 12px; color: #0f172a; flex: 1; }
    .bn-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .bn-metrics span {
      font-size: 10px;
      font-weight: 700;
      color: #334155;
      background: rgba(255,255,255,.75);
      border-radius: 999px;
      padding: 3px 8px;
      border: 1px solid rgba(148,163,184,.25);
    }

    .bn-badge {
      font-size: 9px; font-weight: 700; padding: 2px 7px; border-radius: 99px;
      text-transform: uppercase;
    }
    .bn-badge-high   { background: #fee2e2; color: #dc2626; }
    .bn-badge-medium { background: #fef3c7; color: #d97706; }
    .bn-badge-low    { background: #dcfce7; color: #16a34a; }

    .bn-desc { font-size: 11px; color: #475569; margin: 0 0 6px; line-height: 1.4; }
    .bn-rec {
      display: flex; gap: 5px; align-items: flex-start;
      font-size: 11px; color: #0f172a; font-weight: 600;
    }
    .bn-rec mat-icon { font-size: 13px; width: 13px; height: 13px; color: #d97706; flex-shrink: 0; margin-top: 1px; }

    .bn-parallel-card {
      display: flex; gap: 8px; padding: 10px 12px;
      background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px;
      font-size: 11px; color: #166534;
    }
    .bn-parallel-card mat-icon { color: #16a34a; flex-shrink: 0; }

    /* ── Responsive ─────────────────────────────────────────── */
    @media (max-width: 1100px) {
      .editor-layout { grid-template-columns: 1fr; height: auto; }
      .inspector-card { height: auto; }
    }
    @media (max-width: 680px) {
      .editor-header { flex-wrap: wrap; }
      .header-actions { margin-left: 0; width: 100%; }
      .two-cols { grid-template-columns: 1fr; }
      .legend { display: none; }
    }
  `]
})
export class WorkflowEditorComponent implements OnInit, OnDestroy {

  @Input() id!: string;
  @ViewChild('boardWrap') boardWrapRef?: ElementRef<HTMLDivElement>;
  @ViewChild('lanesGrid') lanesGridRef?: ElementRef<HTMLDivElement>;

  private api    = inject(ApiService);
  readonly auth  = inject(AuthService);
  private snack  = inject(MatSnackBar);
  private router = inject(Router);
  private collab = inject(WorkflowCollaborationService);

  // ── State ────────────────────────────────────────────────────────────────
  workflow             = signal<Workflow | null>(null);
  departments          = signal<Department[]>([]);
  jobRoles             = signal<JobRole[]>([]);
  allJobRoles          = signal<JobRole[]>([]);
  loading              = signal(true);
  selectedStage        = signal<Stage | null>(null);
  selectedTransitionId = signal<string | null>(null);
  connectingFromId     = signal<string | null>(null);
  connectingLabel      = signal<string>('');
  draggingId           = signal<string | null>(null);
  stagePositions       = signal<Map<string, {x: number; y: number}>>(new Map());
  stageLocks           = signal<Map<string, WorkflowStageLock>>(new Map());
  pendingLockStageId   = signal<string | null>(null);
  private justDragged  = false;

  readonly LANE_W   = 230;
  readonly LANE_GAP = 14;
  svgConnections       = signal<SvgConnection[]>([]);
  svgW                 = signal(0);
  svgH                 = signal(0);
  cursorX              = signal(0);
  cursorY              = signal(0);

  // ── AI panel ──────────────────────────────────────────────────────────────
  aiTab             = signal<'inspector' | 'worky' | 'create' | 'analyze'>('inspector');
  aiCommand         = '';
  aiLoading         = signal(false);
  aiResponse        = signal<any>(null);
  aiHistory         = signal<Array<{role: string; content: string}>>([]);
  workyLoading      = signal(false);
  workyAssistant    = signal<WorkyAssistantResponse | null>(null);
  bottleneckLoading = signal(false);
  bottleneckResult  = signal<any>(null);
  readonly workflowIaExample = `Genera el workflow "Mantenimiento de medidor".

Participan los departamentos: mantenimiento, legal y atencion al cliente.

Un cliente deja su solicitud en atencion al cliente, donde recepcion registra el caso. Luego pasa al area legal, donde el abogado verifica si la empresa es responsable o no.

Si la empresa no es responsable, se notifica al cliente y se cierra el caso.

Si la empresa si es responsable, el caso pasa al area de mantenimiento, donde un tecnico realiza la revision del medidor. Luego un supervisor valida el trabajo realizado.

Finalmente, el area de atencion al cliente informa al cliente sobre la solucion y cierra el caso.`;

  private normalizeDepartment(department: Department): Department {
    return {
      ...department,
      isActive: department.isActive ?? department.active ?? true
    };
  }

  // Stage edit form
  editForm: StageEditForm = this.emptyEditForm();

  // Transition edit form
  transEditName         = '';
  transEditMode: ForwardMode = 'all';
  transEditFields: string[]  = [];
  transEditIncludeFiles = false;

  readonly fieldTypes: FieldType[] = [
    'TEXT','TEXTAREA','NUMBER','DATE','SELECT','CHECKBOX','RADIO','FILE'
  ];

  // ── Computed ──────────────────────────────────────────────────────────────
  selectedTransition = computed(() => {
    const id = this.selectedTransitionId();
    if (!id) return null;
    return this.workflow()?.transitions.find(t => t.id === id) ?? null;
  });

  availableDepartments = computed(() => {
    const workflow = this.workflow();
    const companyId = workflow?.companyId;
    if (!companyId) return [];
    return this.departments()
      .filter(department => department.companyId === companyId && department.isActive)
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  sourceStageFields = computed(() => {
    const trans = this.selectedTransition();
    if (!trans) return [];
    const wf = this.workflow();
    if (!wf) return [];
    return this.getStageForwardableFields(trans.fromStageId, wf);
    // Bifurcación / Unión actúan como pass-through:
    // muestran los campos que ENTRAN al nodo, no los suyos propios
  });

  // ── Helpers para controlar límites de conexiones en la UI ─────────────────

  /** true si ya existe una transición saliente con esa etiqueta */
  hasOutgoingLabel(stageId: string, label: string): boolean {
    return !!this.workflow()?.transitions?.find(t => t.fromStageId === stageId && t.name === label);
  }

  /** true si el nodo puede añadir más conexiones salientes */
  canAddOutgoing(stage: Stage): boolean {
    const wf = this.workflow();
    if (!wf) return false;
    const type     = this.nodeType(stage);
    const outgoing = wf.transitions.filter(t => t.fromStageId === stage.id).length;
    if (type === 'end')      return false;
    if (type === 'fork')     return true;          // ilimitado
    if (type === 'decision' || type === 'loop') return outgoing < 2;
    return outgoing < 1;  // start, process, join → máx 1
  }

  /** true si el nodo puede recibir más conexiones entrantes */
  canAddIncoming(stage: Stage): boolean {
    const wf = this.workflow();
    if (!wf) return false;
    const type     = this.nodeType(stage);
    const incoming = wf.transitions.filter(t => t.toStageId === stage.id).length;
    if (type === 'start')                return false;
    if (type === 'join' || type === 'end' || type === 'process') return true; // ilimitado
    return incoming < 1; // fork, decision, loop → máx 1
  }

  /** Etiqueta descriptiva del nodo fuente para el inspector de transición */
  transitionSourceLabel(trans: Transition): string {
    const wf = this.workflow();
    if (!wf) return '';
    const src  = wf.stages.find(s => s.id === trans.fromStageId);
    if (!src) return '';
    const type = this.nodeType(src);
    if (type === 'fork') return `(datos que pasan a través de la Bifurcación "${src.name}")`;
    if (type === 'join') return `(datos que pasan a través de la Unión "${src.name}")`;
    if (type === 'decision') return `(datos que pasan a través de la Decisión "${src.name}")`;
    if (type === 'loop') return `(datos que pasan a través de la Iteración "${src.name}")`;
    return src.name;
  }

  /** For a selected stage: what fields/data is arriving from upstream stages */
  incomingDataForSelected = computed(() => {
    const stage = this.selectedStage();
    const wf    = this.workflow();
    if (!stage || !wf) return [];

    return wf.transitions
      .filter(t => t.toStageId === stage.id && (t.forwardConfig?.mode ?? 'all') !== 'none')
      .map(t => {
        const srcStage  = wf.stages.find(s => s.id === t.fromStageId);
        const mode      = t.forwardConfig?.mode ?? 'all';
        const fields = this.getTransitionForwardedFields(t, wf)
          .map(f => ({ label: f.label, name: f.name, type: f.type }));

        return {
          transitionId:   t.id,
          transitionName: t.name ?? '',
          fromStageName:  srcStage?.name ?? t.fromStageId,
          mode,
          fields,
          includeFiles: t.forwardConfig?.includeFiles ?? false
        };
      });
  });

  private getTransitionForwardedFields(
    transition: Transition,
    wf: Workflow,
    visitedStages = new Set<string>()
  ): FormField[] {
    const sourceFields = this.getStageForwardableFields(transition.fromStageId, wf, visitedStages);
    const mode = transition.forwardConfig?.mode ?? 'all';
    const fieldNames = transition.forwardConfig?.fieldNames ?? [];

    if (mode === 'none' || mode === 'files-only') return [];
    if (mode === 'selected') {
      return sourceFields.filter(field => fieldNames.includes(field.name));
    }
    return sourceFields;
  }

  private getStageForwardableFields(
    stageId: string,
    wf: Workflow,
    visitedStages = new Set<string>()
  ): FormField[] {
    if (visitedStages.has(stageId)) return [];
    visitedStages.add(stageId);

    const stage = wf.stages.find(s => s.id === stageId);
    if (!stage) return [];

    const type = this.nodeType(stage);
    if (!this.isPassThroughNodeType(type)) {
      return this.dedupeFieldsByName(stage.formDefinition?.fields ?? []);
    }

    const incomingTransitions = wf.transitions.filter(t => t.toStageId === stage.id);
    const forwardedFields = incomingTransitions.flatMap(transition =>
      this.getTransitionForwardedFields(transition, wf, new Set(visitedStages))
    );

    return this.dedupeFieldsByName(forwardedFields);
  }

  private dedupeFieldsByName(fields: FormField[]): FormField[] {
    const seen = new Set<string>();
    const deduped: FormField[] = [];
    for (const field of fields) {
      if (seen.has(field.name)) continue;
      seen.add(field.name);
      deduped.push(field);
    }
    return deduped;
  }

  allStages = computed(() => this.workflow()?.stages ?? []);

  canvasW = computed(() => {
    const n = this.lanes().length;
    return Math.max(n * (this.LANE_W + this.LANE_GAP) + this.LANE_GAP, 800);
  });

  canvasH = computed(() => {
    const positions = this.stagePositions();
    let maxY = 700;
    positions.forEach(p => { if (p.y + 250 > maxY) maxY = p.y + 250; });
    return maxY;
  });

  /** Dashed line from source stage to cursor while user is drawing a connection */
  inProgressPath = computed((): string => {
    const fromId = this.connectingFromId();
    if (!fromId) return '';
    const wrap = this.boardWrapRef?.nativeElement;
    if (!wrap) return '';
    const fromEl = wrap.querySelector<HTMLElement>(`[data-stage-id="${fromId}"]`);
    if (!fromEl) return '';
    const fromShape = fromEl.querySelector<HTMLElement>('.uml-shape');
    const bRect     = wrap.getBoundingClientRect();
    const srcRect   = (fromShape ?? fromEl).getBoundingClientRect();
    const x1 = srcRect.right - bRect.left + wrap.scrollLeft;
    const y1 = srcRect.top   - bRect.top  + wrap.scrollTop + srcRect.height / 2;
    const x2 = this.cursorX();
    const y2 = this.cursorY();
    const gap = Math.max(Math.abs(x2 - x1) * 0.45, 60);
    return `M${x1},${y1} C${x1 + gap},${y1} ${x2 - gap},${y2} ${x2},${y2}`;
  });

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  constructor() {
    afterRender(() => { this.computeConnections(); });
  }

  ngOnInit() {
    this.connectCollaboration();
    this.load();
  }

  ngOnDestroy() {
    if (this.collabConnectTimer) {
      clearTimeout(this.collabConnectTimer);
      this.collabConnectTimer = null;
    }
    const selected = this.selectedStage();
    if (selected && this.isStageLockedByMe(selected.id)) {
      this.collab.unlockStage(selected.id);
    }
    this.collab.disconnect();
  }

  @HostListener('document:keydown.escape')
  onEscape() { this.cancelConnect(); }

  // ── Data loading ──────────────────────────────────────────────────────────
  load() {
    this.loading.set(true);
    this.api.get<Workflow>(`/workflows/${this.id}`).subscribe({
      next: wf => {
        this.workflow.set(wf);
        const companyId = wf.companyId;
        const departmentsRequest = companyId
          ? this.api.get<Department[]>(`/departments?companyId=${companyId}`)
          : this.api.get<Department[]>('/departments');

        departmentsRequest.subscribe({
          next: departments => {
            this.departments.set(departments.map(department => this.normalizeDepartment(department)));
            this.loading.set(false);
            this.initPositions(wf);
            // Load all job roles for AI context
            const deptIds = departments.map((d: any) => d.id);
            Promise.all(deptIds.map((did: string) =>
              firstValueFrom(this.api.get<JobRole[]>(`/job-roles?departmentId=${did}`)).catch(() => [] as JobRole[])
            )).then(results => {
              const flat = (results as JobRole[][]).flat().filter((r: JobRole) => r.isActive ?? (r as any).active ?? true);
              this.allJobRoles.set(flat);
            });
            const sel = this.selectedStage();
            if (sel) {
              const refreshed = wf.stages.find(s => s.id === sel.id) ?? null;
              this.selectedStage.set(refreshed);
              if (refreshed) this.loadStageIntoForm(refreshed);
            }
          },
          error: () => {
            this.departments.set([]);
            this.loading.set(false);
            this.snack.open('No se pudieron cargar los departamentos', '', { duration: 2500 });
          }
        });
      },
      error: () => { this.loading.set(false); this.snack.open('Error al cargar workflow', '', { duration: 2500 }); }
    });
  }

  goBack() { this.router.navigate(['/workflows']); }

  // ── SVG connection drawing — anclas UML 2.5 + líneas rectas/diagonales ───
  private svgAnchor(
    el: HTMLElement, type: NodeVisualType, side: 'exit' | 'enter',
    wrap: HTMLElement, bRect: DOMRect
  ): { x: number; y: number } {
    const shape = el.querySelector<HTMLElement>('.uml-shape') ?? el;
    const r = shape.getBoundingClientRect();
    const sl = wrap.scrollLeft, st = wrap.scrollTop;
    const cx = (r.left + r.right)  / 2 - bRect.left + sl;
    const cy = (r.top  + r.bottom) / 2 - bRect.top  + st;
    const top    = r.top    - bRect.top  + st;
    const bottom = r.bottom - bRect.top  + st;
    const left   = r.left   - bRect.left + sl;
    const right  = r.right  - bRect.left + sl;

    // START: sale siempre por ABAJO
    if (type === 'start') return { x: cx, y: bottom };
    // END: entra siempre por ARRIBA
    if (type === 'end')   return { x: cx, y: top };
    // FORK/JOIN: sale por ABAJO, entra por ARRIBA (flujo vertical)
    if (type === 'fork' || type === 'join')
      return side === 'exit' ? { x: cx, y: bottom } : { x: cx, y: top };
    // PROCESS/DECISION: sale por la DERECHA, entra por la IZQUIERDA
    return side === 'exit' ? { x: right, y: cy } : { x: left, y: cy };
  }

  computeConnections() {
    const wrap = this.boardWrapRef?.nativeElement;
    const grid = this.lanesGridRef?.nativeElement;
    const wf   = this.workflow();
    if (!wrap || !grid || !wf) return;

    const bRect    = wrap.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    this.svgW.set(Math.max(gridRect.width  + 80, 400));
    this.svgH.set(Math.max(gridRect.height + 80, 300));

    const selectedId = this.selectedTransitionId();
    const connections: SvgConnection[] = [];

    for (const t of wf.transitions) {
      const fromEl = wrap.querySelector<HTMLElement>(`[data-stage-id="${t.fromStageId}"]`);
      const toEl   = wrap.querySelector<HTMLElement>(`[data-stage-id="${t.toStageId}"]`);
      if (!fromEl || !toEl) continue;

      const fromStage = wf.stages.find(s => s.id === t.fromStageId);
      const toStage   = wf.stages.find(s => s.id === t.toStageId);
      const fromType  = this.nodeType(fromStage!);
      const toType    = this.nodeType(toStage!);

      const isDecision    = fromType === 'decision';
      const isLoop        = fromType === 'loop';
      const isTrueBranch  = isDecision && t.name === (fromStage?.trueLabel  ?? 'Sí');
      const isFalseBranch = isDecision && t.name === (fromStage?.falseLabel ?? 'No');
      const isLoopExit    = isLoop     && t.name === (fromStage?.falseLabel ?? 'Salir');
      const isBackEdge    = !!fromStage && !!toStage && fromStage.order > toStage.order;

      // Calcular ancla de SALIDA — para decisión, la rama Sí sale por ABAJO
      let p1: { x: number; y: number };
      if (isDecision) {
        const shape = fromEl.querySelector<HTMLElement>('.uml-shape') ?? fromEl;
        const r = shape.getBoundingClientRect();
        const sl = wrap.scrollLeft, st = wrap.scrollTop;
        const cx     = (r.left + r.right)  / 2 - bRect.left + sl;
        const cy     = (r.top  + r.bottom) / 2 - bRect.top  + st;
        const bottom = r.bottom - bRect.top  + st;
        const right  = r.right  - bRect.left + sl;
        // Sí → fondo del diamante  |  No → lado derecho
        p1 = isTrueBranch ? { x: cx, y: bottom } : { x: right, y: cy };
      } else {
        p1 = this.svgAnchor(fromEl, fromType, 'exit', wrap, bRect);
      }

      // Ancla de ENTRADA
      const p2 = this.svgAnchor(toEl, toType, 'enter', wrap, bRect);

      let path: string;
      let color = '#1e293b';

      if (isBackEdge) {
        // ITERATIVO: L ortogonal a la derecha para mostrar el retorno
        const swingX = Math.max(p1.x, p2.x) + 90;
        path  = `M${p1.x},${p1.y} L${swingX},${p1.y} L${swingX},${p2.y} L${p2.x},${p2.y}`;
        color = '#7c3aed';
      } else {
        // Línea recta diagonal — estilo UML clásico
        path = `M${p1.x},${p1.y} L${p2.x},${p2.y}`;
      }

      if (isTrueBranch)  color = '#16a34a';
      if (isFalseBranch) color = '#ea580c';
      if (isLoopExit)    color = '#ea580c';

      connections.push({
        transitionId: t.id,
        path,
        label:  t.name ?? '',
        labelX: (p1.x + p2.x) / 2,
        labelY: (p1.y + p2.y) / 2 - 10,
        selected: t.id === selectedId,
        color
      });
    }
    this.svgConnections.set(connections);
  }

  markerSuffix(color: string): string {
    if (color === '#16a34a') return 'true';
    if (color === '#ea580c') return 'false';
    if (color === '#7c3aed') return 'iterative';
    return 'default';
  }

  // ── Free drag (mouse-based) ────────────────────────────────────────────────
  private dragOffset   = { x: 0, y: 0 };
  private dragStartPos = { x: 0, y: 0 };
  private dragInitialNodePos = { x: 0, y: 0 };
  private didMove      = false;
  private lastMoveBroadcastAt = 0;
  private collabConnectTimer: ReturnType<typeof setTimeout> | null = null;

  /** Returns the canvas position for a stage, falling back to layout defaults */
  stagePos(stageId: string): { x: number; y: number } {
    return this.stagePositions().get(stageId) ?? { x: 0, y: 60 };
  }

  /** Called once after each load() to set/keep node positions */
  private initPositions(wf: Workflow) {
    const current = this.stagePositions();
    const next    = new Map(current);

    // Compute default grid positions (lane index × LANE_W, stacked vertically)
    const laneList = this.lanes();
    laneList.forEach((laneId, li) => {
      this.laneStages(laneId).forEach((stage, si) => {
        if (!next.has(stage.id)) {
          // Use persisted posX/posY if available, otherwise compute from grid
          next.set(stage.id, {
            x: stage.posX ?? (li * (this.LANE_W + this.LANE_GAP) + this.LANE_GAP),
            y: stage.posY ?? (si  * 190 + 60)
          });
        }
      });
    });

    // Also init any stages not covered yet (they might not belong to a lane yet)
    for (const stage of wf.stages) {
      if (!next.has(stage.id)) {
        next.set(stage.id, { x: stage.posX ?? 16, y: stage.posY ?? 60 });
      }
    }

    this.stagePositions.set(next);
  }

  onNodeMouseDown(stage: Stage, evt: MouseEvent) {
    if (evt.button !== 0) return;
    evt.stopPropagation();
    evt.preventDefault();
    if (this.isStageLockedByOther(stage.id)) {
      this.snack.open(this.stageLockTitle(stage.id), '', { duration: 2500 });
      return;
    }
    // selectStage handles the lock — no duplicate lock here
    if (this.selectedStage()?.id !== stage.id) {
      const prev = this.selectedStage();
      if (prev && this.collab.isConnected() && this.isStageLockedByMe(prev.id)) {
        this.collab.unlockStage(prev.id);
      }
      this.selectStage(stage);
    }
    this.startDragInteraction(stage, evt);
  }

  onMouseUp(evt: MouseEvent) {
    const id = this.draggingId();
    if (!id) return;

    if (this.didMove) {
      const pos = this.stagePos(id);
      this.collab.moveStage(id, pos.x, pos.y);
      this.api.patch(`/workflow-stages/${id}`, { posX: pos.x, posY: pos.y })
        .subscribe({ error: () => {} });
      evt.stopPropagation();
      // After drag, unlock immediately — lock is only for inspector editing
      if (this.isStageLockedByMe(id)) {
        this.collab.unlockStage(id);
      }
      this.justDragged = true;
      setTimeout(() => { this.justDragged = false; }, 300);
    }

    this.draggingId.set(null);
    this.didMove = false;
    this.lastMoveBroadcastAt = 0;
  }

  // ── Mouse tracking ─────────────────────────────────────────────────────────
  onMouseMove(evt: MouseEvent) {
    const wrap = this.boardWrapRef?.nativeElement;
    if (!wrap) return;
    const bRect = wrap.getBoundingClientRect();

    // Free drag
    const draggingId = this.draggingId();
    if (draggingId) {
      const dx = Math.abs(evt.clientX - this.dragStartPos.x);
      const dy = Math.abs(evt.clientY - this.dragStartPos.y);
      if (dx > 3 || dy > 3) this.didMove = true;

      if (this.didMove) {
        const rawX = evt.clientX - bRect.left + wrap.scrollLeft - this.dragOffset.x;
        const rawY = evt.clientY - bRect.top  + wrap.scrollTop  - this.dragOffset.y;
        const next = new Map(this.stagePositions());
        const x = Math.max(0, rawX);
        const y = Math.max(0, rawY);
        next.set(draggingId, { x, y });
        this.stagePositions.set(next);
        this.computeConnections();
        const now = Date.now();
        if (now - this.lastMoveBroadcastAt > 40) {
          this.collab.moveStage(draggingId, x, y);
          this.lastMoveBroadcastAt = now;
        }
      }
      return; // don't update connection cursor while dragging a node
    }

    // Connection-mode cursor tracking
    if (this.connectingFromId()) {
      this.cursorX.set(evt.clientX - bRect.left + wrap.scrollLeft);
      this.cursorY.set(evt.clientY - bRect.top  + wrap.scrollTop);
    }
  }

  // ── Connection mode ────────────────────────────────────────────────────────
  startConnect(stage: Stage, label = '') {
    if (this.isStageLockedByOther(stage.id)) {
      this.snack.open(this.stageLockTitle(stage.id), '', { duration: 2500 });
      return;
    }
    this.clearSelection();
    this.connectingFromId.set(stage.id);
    this.connectingLabel.set(label);
  }

  cancelConnect() {
    this.connectingFromId.set(null);
    this.connectingLabel.set('');
  }

  // ── Stage click (handles both select and connect-target) ──────────────────
  onStageClick(stage: Stage) {
    if (this.justDragged) { this.justDragged = false; return; }
    if (this.isStageLockedByOther(stage.id)) {
      this.snack.open(this.stageLockTitle(stage.id), '', { duration: 2500 });
      return;
    }
    const fromId = this.connectingFromId();
    if (fromId && fromId !== stage.id) {
      // Complete the connection
      this.createTransitionDirect(fromId, stage.id);
    } else if (!fromId) {
      this.requestStageLock(stage);
    }
  }

  private createTransitionDirect(fromId: string, toId: string) {
    const wf = this.workflow();
    if (!wf) return;

    const fromStage = wf.stages.find(s => s.id === fromId);
    const toStage   = wf.stages.find(s => s.id === toId);
    if (!fromStage || !toStage) return;

    const fromType = this.nodeType(fromStage);
    const toType   = this.nodeType(toStage);

    // Conexión duplicada
    if (wf.transitions.some(t => t.fromStageId === fromId && t.toStageId === toId)) {
      this.snack.open('Ya existe una conexión entre estas etapas', '', { duration: 2500 });
      this.connectingFromId.set(null); return;
    }

    // ── Límites de conexiones salientes ──
    const outgoing = wf.transitions.filter(t => t.fromStageId === fromId);

    if (fromType === 'end') {
      this.snack.open('El nodo Fin no puede tener conexiones salientes', '', { duration: 2800 });
      this.connectingFromId.set(null); return;
    }
    if ((fromType === 'start' || fromType === 'process' || fromType === 'join') && outgoing.length >= 1) {
      this.snack.open(`Este nodo ya tiene su única conexión saliente permitida`, '', { duration: 2800 });
      this.connectingFromId.set(null); return;
    }
    if ((fromType === 'decision' || fromType === 'loop') && outgoing.length >= 2) {
      this.snack.open('Este nodo solo admite 2 ramas', '', { duration: 2800 });
      this.connectingFromId.set(null); return;
    }

    // ── Límites de conexiones entrantes ──
    const incoming = wf.transitions.filter(t => t.toStageId === toId);

    if (toType === 'start') {
      this.snack.open('El nodo Inicio no puede recibir conexiones', '', { duration: 2800 });
      this.connectingFromId.set(null); return;
    }
    if ((toType === 'fork' || toType === 'loop') && incoming.length >= 1) {
      this.snack.open(`Este nodo solo admite 1 conexión entrante`, '', { duration: 2800 });
      this.connectingFromId.set(null); return;
    }

    const label = this.connectingLabel() || (fromStage?.isConditional ? (fromStage.trueLabel ?? 'Sí') : '');
    this.api.post<Transition>('/workflow-transitions', {
      workflowId: this.id, fromStageId: fromId, toStageId: toId, name: label
    }).subscribe({
      next: (trans) => {
        this.connectingFromId.set(null);
        this.connectingLabel.set('');
        this.snack.open('Conexión creada · configura qué datos pasan por esta flecha', '', { duration: 3500 });
        this.load();
        setTimeout(() => this.selectTransitionById(trans.id), 600);
      },
      error: () => {
        this.connectingFromId.set(null);
        this.connectingLabel.set('');
        this.snack.open('No se pudo crear la conexión', '', { duration: 2500 });
      }
    });
  }

  // ── Selection ──────────────────────────────────────────────────────────────
  selectStage(stage: Stage) {
    this.selectedStage.set(stage);
    this.selectedTransitionId.set(null);
    this.loadStageIntoForm(stage);
    this.newTransitionTarget = '';
  }

  selectTransitionById(id: string) {
    const t = this.workflow()?.transitions.find(tr => tr.id === id);
    if (!t) return;
    const selected = this.selectedStage();
    if (selected && this.isStageLockedByMe(selected.id)) {
      this.collab.unlockStage(selected.id);
    }
    this.selectedTransitionId.set(id);
    this.selectedStage.set(null);
    this.transEditName         = t.name ?? '';
    this.transEditMode         = (t.forwardConfig?.mode ?? 'all') as ForwardMode;
    this.transEditFields       = [...(t.forwardConfig?.fieldNames ?? [])];
    this.transEditIncludeFiles = t.forwardConfig?.includeFiles ?? false;
  }

  clearSelection() {
    const selected = this.selectedStage();
    if (selected && this.collab.isConnected() && this.isStageLockedByMe(selected.id)) {
      this.collab.unlockStage(selected.id);
    }
    this.pendingLockStageId.set(null);
    this.selectedStage.set(null);
    this.selectedTransitionId.set(null);
  }

  onBoardClick(_: MouseEvent) {
    if (this.connectingFromId()) { this.cancelConnect(); return; }
    this.clearSelection();
  }

  // ── Lane helpers ───────────────────────────────────────────────────────────
  lanes(): string[] {
    const workflow = this.workflow();
    const stages = workflow?.stages ?? [];
    const availableIds = this.availableDepartments().map(department => department.id);
    const presentIds = stages
      .map(stage => stage.responsibleDepartmentId)
      .filter((value): value is string => Boolean(value));
    const ids = Array.from(new Set([...availableIds, ...presentIds]));
    return ids.filter(id => this.laneStages(id).length > 0 || availableIds.includes(id));
  }

  laneStages(departmentId: string): Stage[] {
    return (this.workflow()?.stages ?? [])
      .filter(stage => stage.responsibleDepartmentId === departmentId)
      .sort((a, b) => a.order - b.order);
  }

  laneColor(departmentId: string): string {
    const palette = ['#4f46e5', '#0891b2', '#059669', '#7c3aed', '#d97706', '#db2777', '#0284c7', '#475569'];
    const seed = departmentId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return palette[seed % palette.length];
  }

  departmentLabel(departmentId?: string): string {
    if (!departmentId) return 'Sin departamento';
    return this.departments().find(department => department.id === departmentId)?.name
      ?? this.workflow()?.stages.find(stage => stage.responsibleDepartmentId === departmentId)?.responsibleDepartmentName
      ?? 'Departamento';
  }

  nodeType(stage: Stage): NodeVisualType {
    const t = (stage.nodeType ?? 'process').toLowerCase();
    return (['start','process','decision','end','fork','join','loop'].includes(t) ? t : 'process') as NodeVisualType;
  }

  isProcessNodeType(nodeType: string | null | undefined): boolean {
    return (nodeType ?? 'process').toLowerCase() === 'process';
  }

  isPassThroughNodeType(nodeType: string | null | undefined): boolean {
    return ['decision', 'fork', 'join', 'loop'].includes((nodeType ?? '').toLowerCase());
  }

  getStageName(id: string): string {
    return this.workflow()?.stages.find(s => s.id === id)?.name ?? id;
  }

  transitionsFrom(stageId: string): Transition[] {
    return (this.workflow()?.transitions ?? []).filter(t => t.fromStageId === stageId);
  }

  transitionsFromSelected(): Transition[] {
    const s = this.selectedStage();
    return s ? this.transitionsFrom(s.id) : [];
  }

  // ── Stage CRUD ─────────────────────────────────────────────────────────────
  newTransitionTarget = '';

  emptyEditForm(): StageEditForm {
    return {
      name: '', description: '', nodeType: 'process',
      responsibleDepartmentId: '', responsibleJobRoleId: '', flowType: 'SECUENCIAL',
      slaHours: 24, requiresApproval: false, requiresForm: false,
      requiresFile: false, isConditional: false,
      condition: '', trueLabel: 'Sí', falseLabel: 'No',
      formTitle: 'Formulario', formFields: []
    };
  }

  loadStageIntoForm(stage: Stage) {
    const type = this.nodeType(stage);
    const deptId = stage.responsibleDepartmentId ?? this.availableDepartments()[0]?.id ?? '';
    const savedJobRoleId = (stage as any).responsibleJobRoleId ?? '';
    const isLoop = type === 'loop';
    const isDecision = type === 'decision';
    const isProcess = this.isProcessNodeType(type);
    this.editForm = {
      name: stage.name, description: isProcess ? (stage.description ?? '') : '',
      nodeType: type,
      responsibleDepartmentId: isProcess ? deptId : '',
      responsibleJobRoleId: '',
      flowType: isProcess ? (stage.flowType ?? 'SECUENCIAL') : 'SECUENCIAL',
      slaHours: isProcess ? (stage.slaHours ?? 24) : 24,
      requiresApproval: isProcess ? stage.requiresApproval : false,
      requiresForm: isProcess ? stage.requiresForm : false,
      requiresFile: isProcess ? !!stage.requiresFile : false,
      isConditional: isLoop || isDecision,
      condition: isLoop || isDecision ? (stage.condition ?? '') : '',
      trueLabel: stage.trueLabel ?? (isLoop ? 'Repetir' : 'Sí'),
      falseLabel: stage.falseLabel ?? (isLoop ? 'Salir' : 'No'),
      formTitle: isProcess ? (stage.formDefinition?.title ?? 'Formulario') : 'Formulario',
      formFields: isProcess
        ? (stage.formDefinition?.fields ?? []).map(f => ({ ...f, options: f.options ?? [] }))
        : []
    };
    if (isProcess && deptId) {
      this.loadJobRoles(deptId, savedJobRoleId);
    } else {
      this.jobRoles.set([]);
    }
  }

  loadJobRoles(departmentId: string, preselectId = '') {
    if (!departmentId) { this.jobRoles.set([]); return; }
    this.api.get<JobRole[]>(`/job-roles?departmentId=${departmentId}`).subscribe({
      next: roles => {
        this.jobRoles.set(roles.filter(r => r.isActive ?? (r as any).active ?? true));
        // Set value AFTER options exist so mat-select can match correctly
        if (preselectId) {
          setTimeout(() => { this.editForm.responsibleJobRoleId = preselectId; }, 0);
        }
      },
      error: () => this.jobRoles.set([])
    });
  }

  onDepartmentChange(departmentId: string) {
    this.editForm.responsibleJobRoleId = '';
    this.loadJobRoles(departmentId);
  }

  onNodeTypeChange(nodeType: string) {
    if (this.isProcessNodeType(nodeType)) {
      if (!this.editForm.responsibleDepartmentId) {
        this.editForm.responsibleDepartmentId = this.availableDepartments()[0]?.id ?? '';
      }
      if (this.editForm.responsibleDepartmentId) {
        this.loadJobRoles(this.editForm.responsibleDepartmentId);
      }
      this.editForm.isConditional = false;
      return;
    }

    this.jobRoles.set([]);
    this.editForm.description = '';
    this.editForm.responsibleDepartmentId = '';
    this.editForm.responsibleJobRoleId = '';
    this.editForm.flowType = 'SECUENCIAL';
    this.editForm.slaHours = 24;
    this.editForm.requiresApproval = false;
    this.editForm.requiresForm = false;
    this.editForm.requiresFile = false;
    this.editForm.formTitle = 'Formulario';
    this.editForm.formFields = [];

    if (nodeType === 'loop') {
      this.editForm.isConditional = true;
      this.editForm.trueLabel = this.editForm.trueLabel || 'Repetir';
      this.editForm.falseLabel = this.editForm.falseLabel || 'Salir';
      return;
    }

    if (nodeType === 'decision') {
      this.editForm.isConditional = true;
      this.editForm.trueLabel = this.editForm.trueLabel || 'SÃ­';
      this.editForm.falseLabel = this.editForm.falseLabel || 'No';
      return;
    }

    this.editForm.isConditional = false;
    this.editForm.condition = '';
    this.editForm.trueLabel = '';
    this.editForm.falseLabel = '';
  }

  openNewStage() {
    const wf = this.workflow();
    if (!wf) return;
    const defaultDepartmentId = this.availableDepartments()[0]?.id;
    if (!defaultDepartmentId) {
      this.snack.open('Primero crea un departamento para la empresa de este workflow', '', { duration: 3500 });
      return;
    }
    const order = Math.max(0, ...wf.stages.map(s => s.order)) + 1;
    this.api.post<Stage>('/workflow-stages', {
      workflowId: this.id, name: `Etapa ${order}`, description: '', order,
      responsibleDepartmentId: defaultDepartmentId, flowType: 'SECUENCIAL',
      slaHours: 24, requiresApproval: false, requiresForm: false, requiresFile: false,
      nodeType: 'process', isConditional: false, trueLabel: 'Sí', falseLabel: 'No'
    }).subscribe({
      next: stage => {
        this.snack.open('Etapa creada', '', { duration: 2000 });
        this.load();
        setTimeout(() => this.selectStage(stage), 300);
      },
      error: () => this.snack.open('No se pudo crear la etapa', '', { duration: 2500 })
    });
  }

  saveStage() {
    const stage = this.selectedStage();
    if (!stage) return;
    const isProcess = this.isProcessNodeType(this.editForm.nodeType);
    if (isProcess && !this.editForm.responsibleDepartmentId) {
      this.snack.open('Selecciona un departamento responsable', '', { duration: 2500 });
      return;
    }
    const payload = {
      name: this.editForm.name,
      description: isProcess ? this.editForm.description : '',
      nodeType: this.editForm.nodeType,
      responsibleDepartmentId: isProcess ? this.editForm.responsibleDepartmentId : null,
      responsibleJobRoleId: isProcess ? (this.editForm.responsibleJobRoleId || null) : null,
      flowType: isProcess ? this.editForm.flowType : 'SECUENCIAL',
      slaHours: isProcess ? Number(this.editForm.slaHours) : 24,
      requiresApproval: isProcess ? this.editForm.requiresApproval : false,
      requiresForm: isProcess ? this.editForm.requiresForm : false,
      requiresFile: isProcess ? this.editForm.requiresFile : false,
      isConditional: this.editForm.nodeType === 'loop' || this.editForm.nodeType === 'decision',
      condition: this.editForm.nodeType === 'loop' || this.editForm.nodeType === 'decision' ? this.editForm.condition : '',
      trueLabel: this.editForm.nodeType === 'loop' || this.editForm.nodeType === 'decision' ? this.editForm.trueLabel : '',
      falseLabel: this.editForm.nodeType === 'loop' || this.editForm.nodeType === 'decision' ? this.editForm.falseLabel : ''
    };
    this.api.patch<Stage>(`/workflow-stages/${stage.id}`, payload).subscribe({
      next: () => {
        if (this.editForm.requiresForm) {
          const normalizedFormFields = this.normalizeFormFields(this.editForm.formFields);
          this.editForm.formFields = normalizedFormFields;
          const fields = normalizedFormFields.map((f, i) => ({
            id: f.id, label: f.label,
            name: f.name,
            type: f.type, required: f.isRequired,
            placeholder: f.placeholder ?? '', options: f.options ?? [], order: i + 1
          }));
          this.api.post('/forms', { stageId: stage.id, title: this.editForm.formTitle, fields }).subscribe({
            next: () => { this.snack.open('Etapa actualizada', '', { duration: 2000 }); this.load(); },
            error: () => this.snack.open('Guardó la etapa pero falló el formulario', '', { duration: 3000 })
          });
        } else {
          this.api.delete(`/forms/stage/${stage.id}`).subscribe({ next: () => {}, error: () => {} });
          this.snack.open('Etapa actualizada', '', { duration: 2000 });
          this.load();
        }
      },
      error: () => this.snack.open('No se pudo guardar la etapa', '', { duration: 2500 })
    });
  }

  deleteStage(stage: Stage) {
    if (!confirm(`¿Eliminar la etapa "${stage.name}"?`)) return;
    this.api.delete(`/workflow-stages/${stage.id}`).subscribe({
      next: () => { this.clearSelection(); this.snack.open('Etapa eliminada', '', { duration: 2000 }); this.load(); },
      error: () => this.snack.open('No se pudo eliminar la etapa', '', { duration: 2500 })
    });
  }

  // ── Transition CRUD ────────────────────────────────────────────────────────
  saveTransition() {
    const t = this.selectedTransition();
    if (!t) return;
    this.api.patch(`/workflow-transitions/${t.id}`, {
      name: this.transEditName,
      forwardConfig: {
        mode: this.transEditMode,
        fieldNames: this.transEditMode === 'selected' ? this.transEditFields : [],
        includeFiles: this.transEditIncludeFiles
      }
    }).subscribe({
      next: () => { this.snack.open('Conexión guardada', '', { duration: 2000 }); this.load(); },
      error: () => this.snack.open('No se pudo guardar', '', { duration: 2500 })
    });
  }

  deleteTransition(id: string) {
    this.api.delete(`/workflow-transitions/${id}`).subscribe({
      next: () => {
        if (this.selectedTransitionId() === id) this.selectedTransitionId.set(null);
        this.snack.open('Conexión eliminada', '', { duration: 2000 }); this.load();
      },
      error: () => this.snack.open('No se pudo eliminar', '', { duration: 2500 })
    });
  }

  deleteSelectedTransition() {
    const t = this.selectedTransition();
    if (!t || !confirm('¿Eliminar esta conexión?')) return;
    this.deleteTransition(t.id);
  }

  toggleFieldForward(name: string, checked: boolean) {
    this.transEditFields = checked
      ? [...this.transEditFields, name]
      : this.transEditFields.filter(f => f !== name);
  }

  // ── Form field helpers ─────────────────────────────────────────────────────
  addField() {
    const nextName = this.buildUniqueFieldName('campo_nuevo', this.editForm.formFields);
    this.editForm.formFields = [
      ...this.editForm.formFields,
      {
        id: crypto.randomUUID(), label: 'Campo nuevo', name: nextName,
        type: 'TEXT', placeholder: '', options: [], isRequired: false,
        order: this.editForm.formFields.length + 1
      }
    ];
  }

  removeField(i: number) {
    this.editForm.formFields = this.editForm.formFields.filter((_, idx) => idx !== i);
  }

  fieldTypeIcon(type: string): string {
    const map: Record<string, string> = {
      TEXT: 'short_text', TEXTAREA: 'notes', NUMBER: 'tag',
      DATE: 'calendar_today', SELECT: 'arrow_drop_down_circle',
      CHECKBOX: 'check_box', RADIO: 'radio_button_checked', FILE: 'upload_file'
    };
    return map[type] ?? 'text_fields';
  }

  moveField(i: number, dir: -1 | 1) {
    const arr = [...this.editForm.formFields];
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    this.editForm.formFields = arr;
  }

  private normalizeFormFields(fields: FormField[]): FormField[] {
    const usedNames = new Set<string>();
    return fields.map((field, index) => {
      const baseName = this.slugifyFieldName(field.name || field.label || `campo_${index + 1}`);
      const uniqueName = this.buildUniqueFieldName(baseName, [], usedNames);
      return {
        ...field,
        name: uniqueName,
        order: index + 1
      };
    });
  }

  private buildUniqueFieldName(baseName: string, fields: FormField[], usedNames = new Set<string>()): string {
    const existingNames = new Set(
      fields
        .map(field => this.slugifyFieldName(field.name))
        .filter(Boolean)
    );

    const normalizedBase = this.slugifyFieldName(baseName);
    let candidate = normalizedBase || 'campo';
    let suffix = 2;

    while (existingNames.has(candidate) || usedNames.has(candidate)) {
      candidate = `${normalizedBase || 'campo'}_${suffix}`;
      suffix += 1;
    }

    usedNames.add(candidate);
    return candidate;
  }

  private slugifyFieldName(value: string | null | undefined): string {
    return (value ?? '')
      .toString()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  // ── AI: Texto → Diagrama ───────────────────────────────────────────────────
  private buildAiContextPayload(extra: Record<string, unknown> = {}) {
    const wf = this.workflow();
    if (!wf) return null;

    return this.sanitizeAiPayloadValue({
      workflowName: wf.name,
      departments: this.availableDepartments().map(d => ({ id: d.id, name: d.name })),
      jobRoles: this.allJobRoles().map(r => ({ id: r.id, name: r.name, departmentId: r.departmentId })),
      stages: wf.stages.map(s => ({
        id: s.id,
        name: s.name,
        nodeType: s.nodeType,
        order: s.order,
        slaHours: s.slaHours,
        description: s.description,
        responsibleDepartmentId: s.responsibleDepartmentId,
        responsibleDepartmentName: s.responsibleDepartmentName,
        responsibleRole: s.responsibleRole,
        trueLabel: s.trueLabel,
        falseLabel: s.falseLabel
      })),
      transitions: wf.transitions,
      ...extra
    });
  }

  sendAiCommand() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden generar workflows con IA', '', { duration: 3500 });
      return;
    }

    const cmd = this.aiCommand.trim();
    if (!cmd || this.aiLoading()) return;
    if (!this.workflow()) return;

    this.aiLoading.set(true);
    this.aiResponse.set(null);

    const safeCommand = this.sanitizeAiPayloadValue(cmd);
    const body = this.buildAiContextPayload({
      command: safeCommand,
      history: this.aiHistory()
    });
    if (!body) {
      this.aiLoading.set(false);
      return;
    }

    this.api.post<any>('/workflow-ai/diagram-command', body).subscribe({
      next: res => {
        this.aiHistory.update(h => [...h,
          { role: 'user', content: safeCommand },
          { role: 'assistant', content: res.interpretation ?? '' }
        ]);
        this.aiResponse.set(res);
        this.aiCommand = '';
        // Auto-execute if there are actions, no click needed
        if (res.actions?.length > 0) {
          this.executeAssistantActions(res.actions, {
            clearAiResponse: true,
            successMessage: 'Cambios aplicados'
          });
        } else {
          this.aiLoading.set(false);
          this.snack.open(res.interpretation ?? 'Sin acciones', '', { duration: 3000 });
        }
      },
      error: (err) => {
        this.aiLoading.set(false);
        const status = err?.status;
        const msg = status === 403
          ? 'Tu usuario no tiene permisos para usar la IA'
          : status === 503
            ? 'La IA no está configurada en el backend. Revisa CLAUDE_API_KEY'
            : err?.error?.message ?? 'Error al conectar con la IA';
        this.snack.open(msg, '', { duration: 4000 });
      }
    });
  }

  loadWorkflowIaExample() {
    this.aiCommand = this.workflowIaExample;
  }

  openAiCreateTab() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden usar la IA', '', { duration: 3000 });
      return;
    }
    this.aiTab.set('create');
  }

  openWorkyTab() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden usar Worky', '', { duration: 3000 });
      return;
    }
    this.aiTab.set('worky');
    if (!this.workyAssistant()) {
      this.loadWorkySuggestions();
    }
  }

  openAiAnalyzeTab() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden usar el análisis con IA', '', { duration: 3000 });
      return;
    }
    this.aiTab.set('analyze');
  }

  private normalizeAiStageRef(value: string | null | undefined): string {
    return (value ?? '')
      .toString()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '_');
  }

  private resolveAiStageRef(ref: string | null | undefined, idMap: Map<string, string>): string | null {
    if (!ref) return null;
    if (idMap.has(ref)) return idMap.get(ref)!;
    return idMap.get(this.normalizeAiStageRef(ref)) ?? null;
  }

  private sanitizeAiRequestText(value: string | null | undefined): string {
    return (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private sanitizeAiPayloadValue<T>(value: T): T {
    if (typeof value === 'string') {
      return this.sanitizeAiRequestText(value) as T;
    }
    if (Array.isArray(value)) {
      return value.map(item => this.sanitizeAiPayloadValue(item)) as T;
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, nested]) => [key, this.sanitizeAiPayloadValue(nested)])
      ) as T;
    }
    return value;
  }

  private resolveAiDepartmentId(name: string | null | undefined): string {
    if (!name) return this.availableDepartments()[0]?.id ?? '';
    const normalized = this.normalizeAiStageRef(name);
    const match = this.availableDepartments().find(d => this.normalizeAiStageRef(d.name) === normalized);
    return match?.id ?? this.availableDepartments()[0]?.id ?? '';
  }

  private resolveAiJobRoleId(name: string | null | undefined, departmentId?: string): string | null {
    if (!name) return null;
    const normalized = this.normalizeAiStageRef(name);
    const candidates = departmentId
      ? this.allJobRoles().filter(r => r.departmentId === departmentId)
      : this.allJobRoles();
    return candidates.find(r => this.normalizeAiStageRef(r.name) === normalized)?.id ?? null;
  }

  private currentUserId(): string {
    return this.collab.getClientId();
  }

  private connectCollaboration() {
    if (!this.auth.user()) {
      this.collabConnectTimer = setTimeout(() => this.connectCollaboration(), 400);
      return;
    }
    if (this.collab.isConnected()) return;

    this.collab.connect(this.id, {
      onSnapshot: locks => {
        const next = new Map<string, WorkflowStageLock>();
        for (const lock of locks) next.set(lock.stageId, lock);
        this.stageLocks.set(next);
      },
      onStageLocked: lock => {
        const next = new Map(this.stageLocks());
        next.set(lock.stageId, lock);
        this.stageLocks.set(next);

        if (this.pendingLockStageId() === lock.stageId && lock.userId === this.currentUserId()) {
          this.pendingLockStageId.set(null);
          const stage = this.workflow()?.stages.find(s => s.id === lock.stageId);
          if (stage) this.selectStage(stage);
        }
      },
      onStageUnlocked: stageId => {
        const next = new Map(this.stageLocks());
        next.delete(stageId);
        this.stageLocks.set(next);
      },
      onStageMoved: event => {
        if (event.userId === this.currentUserId() && this.draggingId() === event.stageId) return;
        const next = new Map(this.stagePositions());
        next.set(event.stageId, { x: event.x, y: event.y });
        this.stagePositions.set(next);
        this.computeConnections();
      },
      onLockDenied: event => {
        if (this.draggingId() === event.stageId) {
          const next = new Map(this.stagePositions());
          next.set(event.stageId, { ...this.dragInitialNodePos });
          this.stagePositions.set(next);
          this.draggingId.set(null);
          this.didMove = false;
          this.computeConnections();
        }
        this.pendingLockStageId.set(null);
        const owner = event.lock?.userName ? ` por ${event.lock.userName}` : '';
        this.snack.open(`Ese nodo ya esta siendo editado${owner}`, '', { duration: 2500 });
      }
    });
  }

  private stageLock(stageId: string): WorkflowStageLock | null {
    return this.stageLocks().get(stageId) ?? null;
  }

  isStageLockedByOther(stageId: string): boolean {
    const lock = this.stageLock(stageId);
    return !!lock && lock.userId !== this.currentUserId();
  }

  isStageLockedByMe(stageId: string): boolean {
    const lock = this.stageLock(stageId);
    return !!lock && lock.userId === this.currentUserId();
  }

  stageLockTitle(stageId: string): string {
    const lock = this.stageLock(stageId);
    if (!lock) return '';
    return lock.userId === this.currentUserId()
      ? 'Lo estas editando tu'
      : `En edicion por ${lock.userName}`;
  }

  private startDragInteraction(stage: Stage, evt: MouseEvent) {
    const wrap = this.boardWrapRef?.nativeElement;
    if (!wrap) return;

    const bRect = wrap.getBoundingClientRect();
    const pos = this.stagePos(stage.id);

    this.draggingId.set(stage.id);
    this.didMove = false;
    this.dragStartPos = { x: evt.clientX, y: evt.clientY };
    this.dragInitialNodePos = { ...pos };
    this.dragOffset = {
      x: (evt.clientX - bRect.left + wrap.scrollLeft) - pos.x,
      y: (evt.clientY - bRect.top + wrap.scrollTop) - pos.y
    };
  }

  private requestStageLock(stage: Stage) {
    if (!this.collab.isConnected()) {
      this.selectStage(stage);
      return;
    }
    if (this.isStageLockedByMe(stage.id)) {
      this.selectStage(stage);
      return;
    }
    if (this.isStageLockedByOther(stage.id)) {
      const owner = this.stageLock(stage.id)?.userName;
      this.snack.open(owner ? `Ese nodo esta siendo editado por ${owner}` : 'Ese nodo esta bloqueado', '', { duration: 2500 });
      return;
    }

    const selected = this.selectedStage();
    if (selected && selected.id !== stage.id && this.isStageLockedByMe(selected.id)) {
      this.collab.unlockStage(selected.id);
    }

    this.pendingLockStageId.set(stage.id);
    this.collab.lockStage(stage.id);
  }

  loadWorkySuggestions() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden usar Worky', '', { duration: 3000 });
      return;
    }

    const body = this.buildAiContextPayload();
    if (!body) return;

    this.workyLoading.set(true);
    this.api.post<WorkyAssistantResponse>('/workflow-ai/worky-suggestions', body).subscribe({
      next: (res) => {
        this.workyLoading.set(false);
        this.workyAssistant.set(res);
      },
      error: (err) => {
        this.workyLoading.set(false);
        const status = err?.status;
        const msg = status === 403
          ? 'Tu usuario no tiene permisos para usar Worky'
          : status === 503
            ? 'La IA no estÃ¡ configurada en el backend. Revisa CLAUDE_API_KEY'
            : err?.error?.message ?? 'Error al consultar a Worky';
        this.snack.open(msg, '', { duration: 4000 });
      }
    });
  }

  applyWorkySuggestion(suggestion: WorkySuggestion) {
    if (!suggestion.actions?.length) {
      this.snack.open('Esta sugerencia no tiene una acciÃ³n automÃ¡tica todavÃ­a', '', { duration: 3000 });
      return;
    }

    this.executeAssistantActions(suggestion.actions, {
      successMessage: 'Sugerencia aplicada',
      afterApply: () => setTimeout(() => this.loadWorkySuggestions(), 700)
    });
  }

  executeAiActions() {
    const actions: any[] = this.aiResponse()?.actions ?? [];
    if (!actions.length) return;
    this.executeAssistantActions(actions, {
      clearAiResponse: true,
      successMessage: 'Cambios aplicados'
    });
  }

  private executeAssistantActions(actions: any[], options?: {
    clearAiResponse?: boolean;
    successMessage?: string;
    afterApply?: () => void;
  }) {
    if (!actions.length) {
      this.aiLoading.set(false);
      this.snack.open('No hay acciones ejecutables', '', { duration: 2500 });
      return;
    }
    const wf = this.workflow();
    if (!wf) return;

    this.aiLoading.set(true);
    const deptId = this.availableDepartments()[0]?.id ?? '';
    let nextOrder = Math.max(0, ...wf.stages.map(s => s.order));
    // Map from Claude placeholder IDs → real MongoDB IDs created during execution
    const idMap = new Map<string, string>();
    const failures: string[] = [];

    for (const stage of wf.stages) {
      idMap.set(stage.id, stage.id);
      idMap.set(this.normalizeAiStageRef(stage.id), stage.id);
      idMap.set(this.normalizeAiStageRef(stage.name), stage.id);
    }

    const runActions = async () => {
      for (const action of actions) {
        if (action.type === 'create_stage') {
          await new Promise<void>(resolve => {
            const stageName = this.sanitizeAiRequestText((action.name ?? 'Nueva etapa').trim() || 'Nueva etapa');
            nextOrder += 1;
            const departmentId = this.resolveAiDepartmentId(action.responsibleDepartmentName);
            const jobRoleId = this.resolveAiJobRoleId(action.responsibleJobRoleName, departmentId || deptId);
            this.api.post<Stage>('/workflow-stages', {
              workflowId: this.id,
              name: stageName,
              description: this.sanitizeAiRequestText(action.description ?? ''),
              nodeType: action.nodeType ?? 'process',
              order: typeof action.order === 'number' ? action.order : nextOrder,
              responsibleDepartmentId: departmentId || deptId,
              responsibleJobRoleId: jobRoleId ?? undefined,
              flowType: 'SECUENCIAL', slaHours: action.slaHours ?? 24,
              requiresApproval: false, requiresForm: false, requiresFile: false,
              isConditional: action.nodeType === 'decision',
              trueLabel: this.sanitizeAiRequestText(action.trueLabel ?? 'Si'),
              falseLabel: this.sanitizeAiRequestText(action.falseLabel ?? 'No'),
              posX: typeof action.posX === 'number' ? action.posX : undefined,
              posY: typeof action.posY === 'number' ? action.posY : undefined,
            }).subscribe({
              next: (created: Stage) => {
                if (!created?.id) {
                  failures.push(`La API no devolvió ID al crear "${stageName}"`);
                  resolve();
                  return;
                }
                if (action.placeholderId) {
                  idMap.set(action.placeholderId, created.id);
                  idMap.set(this.normalizeAiStageRef(action.placeholderId), created.id);
                }
                idMap.set(created.id, created.id);
                idMap.set(this.normalizeAiStageRef(stageName), created.id);
                resolve();
              },
              error: (err) => {
                failures.push(err?.error?.message ?? `No se pudo crear "${stageName}"`);
                resolve();
              }
            });
          });
        } else if (action.type === 'update_stage' && action.stageId) {
          const stageId = this.resolveAiStageRef(action.stageId, idMap);
          if (!stageId) {
            failures.push(`No se encontró el nodo a actualizar: ${action.stageId}`);
            continue;
          }
          const payload = {
            ...action,
            ...(action.responsibleDepartmentName
              ? { responsibleDepartmentId: this.resolveAiDepartmentId(action.responsibleDepartmentName) }
              : {})
          };
          await new Promise<void>(resolve => {
            this.api.patch(`/workflow-stages/${stageId}`, payload).subscribe({
              next: () => resolve(),
              error: (err) => {
                failures.push(err?.error?.message ?? `No se pudo actualizar ${action.stageId}`);
                resolve();
              }
            });
          });
        } else if (action.type === 'delete_stage' && action.stageId) {
          const stageId = this.resolveAiStageRef(action.stageId, idMap);
          if (!stageId) {
            failures.push(`No se encontró el nodo a eliminar: ${action.stageId}`);
            continue;
          }
          await new Promise<void>(resolve => {
            this.api.delete(`/workflow-stages/${stageId}`).subscribe({
              next: () => resolve(),
              error: (err) => {
                failures.push(err?.error?.message ?? `No se pudo eliminar ${action.stageId}`);
                resolve();
              }
            });
          });
        } else if (action.type === 'connect_stages' && action.fromStageId && action.toStageId) {
          const fromId = this.resolveAiStageRef(action.fromStageId, idMap);
          const toId = this.resolveAiStageRef(action.toStageId, idMap);
          if (!fromId || !toId) {
            failures.push(`No se pudo conectar ${action.fromStageId} → ${action.toStageId}`);
            continue;
          }
          await new Promise<void>(resolve => {
            this.api.post('/workflow-transitions', { workflowId: this.id, fromStageId: fromId, toStageId: toId, name: action.name ?? '' })
              .subscribe({
                next: () => resolve(),
                error: (err) => {
                  failures.push(err?.error?.message ?? `No se pudo conectar ${action.fromStageId} → ${action.toStageId}`);
                  resolve();
                }
              });
          });
        } else if (action.type === 'disconnect_stages' && action.transitionId) {
          await new Promise<void>(resolve => {
            this.api.delete(`/workflow-transitions/${action.transitionId}`).subscribe({
              next: () => resolve(),
              error: (err) => {
                failures.push(err?.error?.message ?? `No se pudo eliminar la transición ${action.transitionId}`);
                resolve();
              }
            });
          });
        }
      }
      this.aiLoading.set(false);
      if (options?.clearAiResponse) {
        this.aiResponse.set(null);
        this.aiCommand = '';
      }
      this.load();
      options?.afterApply?.();
      this.snack.open(
        failures.length ? `Aplicado con errores: ${failures[0]}` : (options?.successMessage ?? 'Cambios aplicados'),
        '',
        { duration: failures.length ? 5000 : 2000 }
      );
    };

    runActions();
  }

  clearAiHistory() { this.aiHistory.set([]); }

  workyBadgeClass(priority: string): string {
    const map: Record<string, string> = {
      high: 'bn-badge-high',
      medium: 'bn-badge-medium',
      low: 'bn-badge-low'
    };
    return map[priority] ?? 'bn-badge-low';
  }

  aiActionIcon(type: string): string {
    const map: Record<string, string> = {
      create_stage: 'add_circle', update_stage: 'edit', delete_stage: 'delete',
      connect_stages: 'add_link', disconnect_stages: 'link_off', show_diagram: 'account_tree'
    };
    return map[type] ?? 'bolt';
  }

  aiActionLabel(action: any): string {
    switch (action.type) {
      case 'create_stage':    return `Crear nodo: "${action.name}" (${action.nodeType ?? 'proceso'})`;
      case 'update_stage':    return `Actualizar nodo ID: ${action.stageId}`;
      case 'delete_stage':    return `Eliminar nodo ID: ${action.stageId}`;
      case 'connect_stages':  return `Conectar ${action.fromStageId} → ${action.toStageId}${action.name ? ' ("' + action.name + '")' : ''}`;
      case 'disconnect_stages': return `Desconectar transición: ${action.transitionId}`;
      default:                return action.type;
    }
  }

  // ── AI: Análisis de cuellos de botella ─────────────────────────────────────
  analyzeBottlenecks() {
    if (!this.auth.isAdmin()) {
      this.snack.open('Solo administradores pueden analizar workflows con IA', '', { duration: 3500 });
      return;
    }

    const wf = this.workflow();
    if (!wf) return;
    this.bottleneckLoading.set(true);
    this.bottleneckResult.set(null);

    const body = {
      workflowId: wf.id,
      workflowName: wf.name,
      stages: wf.stages.map(s => ({
        id: s.id, workflowId: s.workflowId, name: s.name, nodeType: s.nodeType, slaHours: s.slaHours,
        description: s.description, responsibleDepartmentId: s.responsibleDepartmentId,
        responsibleDepartmentName: s.responsibleDepartmentName,
        requiresApproval: s.requiresApproval
      })),
      transitions: wf.transitions
    };

    this.api.post<any>('/workflow-ai/bottleneck-analysis', body).subscribe({
      next: res => { this.bottleneckLoading.set(false); this.bottleneckResult.set(res); },
      error: (err) => {
        this.bottleneckLoading.set(false);
        const status = err?.status;
        const msg = status === 403
          ? 'Tu usuario no tiene permisos para usar el análisis con IA'
          : status === 503
            ? 'La IA no está configurada en el backend. Revisa CLAUDE_API_KEY'
            : err?.error?.message ?? 'Error al analizar';
        this.snack.open(msg, '', { duration: 4000 });
      }
    });
  }

  bnIcon(type: string): string {
    const map: Record<string, string> = {
      sla_violation: 'timer_off', fan_in: 'merge', role_overload: 'person_alert',
      single_path: 'linear_scale', parallelization: 'account_tree'
    };
    return map[type] ?? 'warning';
  }
}
