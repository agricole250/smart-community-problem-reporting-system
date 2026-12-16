<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'report_code' => $this->report_code,
            'title' => $this->title,
            'description' => $this->description,
            'location' => [
                'address' => $this->location,
                'district' => $this->district,
                'sector' => $this->sector,
                'cell' => $this->cell,
                'village' => $this->village,
                'latitude' => $this->latitude,
                'longitude' => $this->longitude,
            ],
            'status' => $this->status,
            'priority' => $this->priority,
            'citizen' => $this->whenLoaded('citizen', fn () => [
                'id' => $this->citizen->id,
                'full_name' => $this->citizen->full_name,
            ]),
            'category' => $this->whenLoaded('category', fn () => CategoryResource::make($this->category)->resolve()),
            'active_assignment' => $this->whenLoaded('activeAssignment', function () {
                if ($this->activeAssignment === null) {
                    return null;
                }

                return [
                    'department' => [
                        'id' => $this->activeAssignment->department->id,
                        'name' => $this->activeAssignment->department->name,
                    ],
                    'assignee' => $this->activeAssignment->assignee === null ? null : [
                        'id' => $this->activeAssignment->assignee->id,
                        'full_name' => $this->activeAssignment->assignee->full_name,
                    ],
                    'assigned_at' => $this->activeAssignment->assigned_at?->toISOString(),
                ];
            }),
            'assignments' => $this->whenLoaded('assignments', fn () => $this->assignments->map(fn ($assignment) => [
                'id' => $assignment->id,
                'department' => $assignment->department?->name,
                'assignee' => $assignment->assignee?->full_name,
                'assigned_by' => $assignment->assigner?->full_name,
                'assigned_at' => $assignment->assigned_at?->toISOString(),
                'status' => $assignment->assignment_status,
            ])),
            'images' => $this->whenLoaded('images', fn () => $this->images->map(fn ($image) => [
                'id' => $image->id,
                'original_name' => $image->original_name,
                'mime_type' => $image->mime_type,
                'file_size' => $image->file_size,
                'download_url' => route('api.v1.reports.images.download', [
                    'report' => $this->id,
                    'image' => $image->id,
                ]),
                'uploaded_at' => $image->created_at?->toISOString(),
            ])),
            'status_history' => $this->whenLoaded('statusHistories', fn () => $this->statusHistories->map(fn ($history) => [
                'previous_status' => $history->previous_status,
                'new_status' => $history->new_status,
                'remarks' => $history->remarks,
                'changed_by' => $history->changedBy?->full_name,
                'changed_at' => $history->changed_at?->toISOString(),
            ])),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
