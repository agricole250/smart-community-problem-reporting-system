<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Report extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'report_code',
        'citizen_id',
        'category_id',
        'title',
        'description',
        'location',
        'district',
        'sector',
        'cell',
        'village',
        'latitude',
        'longitude',
        'status',
        'priority',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
        ];
    }

    public function citizen(): BelongsTo
    {
        return $this->belongsTo(User::class, 'citizen_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ReportAssignment::class);
    }

    public function activeAssignment(): HasOne
    {
        return $this->hasOne(ReportAssignment::class)
            ->where('assignment_status', 'active')
            ->latestOfMany('assigned_at');
    }

    public function images(): HasMany
    {
        return $this->hasMany(ReportImage::class);
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(StatusHistory::class)->orderBy('changed_at');
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(UserNotification::class);
    }
}
